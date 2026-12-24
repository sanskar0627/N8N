set -euo pipefail

owner_email="${1:-}"
container="${M9M_CONTAINER:-m9m-app}"
postgres_image="postgres:18-alpine"
backup_dir="$HOME/m9m-backups"

say() { printf '\n==> %s\n' "$1"; }
stop() { printf '\nStopped: %s\n' "$1" >&2; exit 1; }
label() { docker inspect "$container" --format "{{index .Config.Labels \"com.docker.compose.$1\"}}"; }
read_env() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\"'\r"; }

cd "$(dirname "$0")/.."
[ -f .env ] || stop "there is no .env file in $(pwd)."
docker inspect "$container" >/dev/null 2>&1 || stop "the container $container was not found."

project="$(label project)"
config="$(label project.config_files)"
[ -n "$project" ] && [ -f "$config" ] || stop "$container was not started with docker compose."
compose() { docker compose -p "$project" -f "$config" "$@"; }

case "$(read_env BETTER_AUTH_URL)" in
  https://*) ;;
  *) [ -n "${M9M_REHEARSAL:-}" ] || stop "BETTER_AUTH_URL in .env has to be the public https address." ;;
esac

database_url="$(read_env DATABASE_URL | sed 's/-pooler\././')"
[ -n "$database_url" ] || stop "DATABASE_URL is missing in .env."
export DATABASE_URL="$database_url"

say "Building the new version while the old one keeps running"
image_id() { docker image inspect "$1" --format '{{.Id}}' 2>/dev/null || true; }
replaced="$(image_id m9m:previous) $(image_id m9m-schema)"
docker tag "$(docker inspect "$container" --format '{{.Image}}')" m9m:previous
compose build app
docker build --quiet --target deps -t m9m-schema .

say "Backing up the database"
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
backup="$backup_dir/m9m-$(date +%Y%m%d-%H%M%S).dump"
(umask 077 && docker run --rm -e DATABASE_URL "$postgres_image" \
  sh -c 'pg_dump --format=custom --no-owner "$DATABASE_URL"' > "$backup")
docker run --rm -i "$postgres_image" pg_restore --list < "$backup" | grep -q 'TABLE DATA public user' \
  || stop "the backup is not complete. Nothing was changed."
echo "Saved to $backup ($(du -h "$backup" | cut -f1))"

if [ -n "$owner_email" ]; then
  if ! grep -q '^OWNER_EMAILS=..*' .env; then
    cp -p .env "$backup_dir/env-$(date +%Y%m%d-%H%M%S)"
    sed -i.tmp '/^OWNER_EMAILS=/d' .env && rm -f .env.tmp
    printf '\nOWNER_EMAILS=%s\n' "$owner_email" >> .env
  fi
  query() {
    docker run --rm -i -e DATABASE_URL "$postgres_image" \
      sh -c 'psql "$DATABASE_URL" -X -q -t -A -v ON_ERROR_STOP=1 -v email="$1"' sh "$owner_email"
  }
  verified="$(echo "SELECT \"emailVerified\" FROM \"user\" WHERE lower(\"email\") = lower(:'email');" | query)"
  case "$verified" in
    t) echo "Owner account $owner_email is ready." ;;
    f)
      printf 'The email of %s is not verified, so it would not get Pro. Mark it as verified? [y/N] ' "$owner_email"
      read -r answer
      if [ "$answer" = "y" ] || [ "$answer" = "Y" ]; then
        echo "UPDATE \"user\" SET \"emailVerified\" = true WHERE lower(\"email\") = lower(:'email');" | query
        echo "Marked as verified."
      else
        stop "the owner email was left unverified. The site was not changed."
      fi
      ;;
    *) echo "No account uses $owner_email yet. Sign in with Google after this to create it." ;;
  esac
fi

say "Updating the database structure"
docker run --rm -e DATABASE_URL m9m-schema npx prisma db push

say "Starting the new version"
compose up -d --no-build app

status="starting"
for _ in $(seq 60); do
  status="$(docker inspect "$container" --format '{{.State.Health.Status}}')"
  [ "$status" = "healthy" ] && break
  sleep 2
done

if [ "$status" = "healthy" ] && docker exec "$container" node -e \
  "fetch('http://127.0.0.1:3000/api/health?db=1').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"; then
  for image in $replaced; do
    [ "$image" = "$(image_id m9m:previous)" ] || [ "$image" = "$(image_id m9m-schema)" ] ||
      docker rmi "$image" >/dev/null 2>&1 || true
  done
  ls -1t "$backup_dir"/m9m-*.dump | tail -n +11 | while read -r old; do rm -f "$old"; done
  say "Done. The new version is live."
  exit 0
fi

docker logs --tail 40 "$container" >&2 || true
image="$(docker inspect "$container" --format '{{.Config.Image}}')"
docker tag m9m:previous "$image"
compose up -d --no-build --force-recreate app
stop "the new version was not healthy, so the previous one is running again. The backup is at $backup."
