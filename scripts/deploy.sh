#!/usr/bin/env bash
set -euo pipefail

repo="${M9M_REPO:-ghcr.io/sanskar0627/m9m}"
settings="${M9M_SETTINGS:-/root/m9m-live/.env}"
backups="${M9M_BACKUPS:-/root/m9m-live/backups}"
network="${M9M_NETWORK:-pokerllm_default}"
port="${M9M_PORT:-3069}"
app="${M9M_NAME:-m9m-app}"
tries="${M9M_TRIES:-60}"
old="$app-previous"
postgres="postgres:18-alpine"
certificates="${M9M_CERTIFICATES:-/etc/ssl/certs/ca-certificates.crt}"
version="${SSH_ORIGINAL_COMMAND:-${1:-}}"

umask 077
mkdir -p "$backups"
log="$backups/last-deploy.log"

say() {
  printf '==> %s\n' "$1" >> "$log"
  printf '==> %s\n' "$1" 2>/dev/null || true
}
stop() {
  say "Stopped: $1"
  exit 1
}
exists() { docker container inspect "$1" >/dev/null 2>&1; }

[ -f "$settings" ] || { echo "The settings file $settings is missing." >&2; exit 1; }
if [ "$version" = "check" ]; then
  exists "$app" && echo "ready"
  exit
fi
[[ "$version" =~ ^[0-9a-f]{40}$ ]] || { echo "This key can only update M9M." >&2; exit 2; }

exec 9> "$backups/.lock"
flock -w 1800 9 || { echo "Another update is still running." >&2; exit 1; }
trap '' HUP PIPE INT TERM
date -u > "$log"

token=""
IFS= read -r -t 10 token || true

put_back() {
  docker rm -f "$app" >/dev/null 2>&1 || true
  docker rename "$old" "$app"
  docker start "$app" >/dev/null
}
if ! exists "$app" && exists "$old"; then
  say "The last update was cut off. Bringing the old version back first"
  put_back
fi
exists "$app" || stop "$app does not exist on this server."

say "Downloading $version"
login="$(mktemp -d)"
trap 'rm -rf "$login"' EXIT
if [ -n "$token" ]; then
  printf '%s' "$token" | DOCKER_CONFIG="$login" docker login "${repo%%/*}" -u github --password-stdin >> "$log" 2>&1 ||
    stop "GitHub did not let the server download the new version."
fi
for image in "$repo:$version" "$repo:$version-schema"; do
  DOCKER_CONFIG="$login" docker pull -q "$image" >> "$log" 2>&1 || stop "the new version could not be downloaded."
done
rm -rf "$login"

DATABASE_URL="$(sed -n 's/^DATABASE_URL=//p' "$settings" | tail -n 1 | sed 's/-pooler\././')"
[ -n "$DATABASE_URL" ] || stop "DATABASE_URL is missing in the settings."
export DATABASE_URL

say "Backing up the database"
backup="$backups/m9m-$(date -u +%Y%m%d-%H%M%S).dump"
docker run --rm --network "$network" -e DATABASE_URL -e PGSSLROOTCERT=/certificates.crt \
  -v "$certificates:/certificates.crt:ro" "$postgres" \
  sh -c 'pg_dump --format=custom --no-owner "$DATABASE_URL"' > "$backup" 2>> "$log" ||
  stop "the backup failed. Nothing was changed."
docker run --rm -i "$postgres" pg_restore --list < "$backup" 2>> "$log" | grep 'TABLE DATA public user' >/dev/null ||
  stop "the backup is not complete. Nothing was changed."

say "Updating the database structure"
docker run --rm --network "$network" -e DATABASE_URL "$repo:$version-schema" npx prisma db push < /dev/null >> "$log" 2>&1 ||
  stop "the database structure could not be updated. The old version is still running."

say "Starting the new version"
docker rm -f "$old" >/dev/null 2>&1 || true
docker stop -t 60 "$app" >/dev/null
docker rename "$app" "$old"

answers() {
  local path="$1"
  for ((i = 0; i < tries; i++)); do
    if docker exec "$app" node -e \
      "fetch('http://127.0.0.1:3000$path').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" < /dev/null >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

if docker run -d --name "$app" --restart unless-stopped --stop-timeout 60 \
  --network "$network" --dns 8.8.8.8 --dns 1.1.1.1 --env-file "$settings" -p "$port:3000" \
  --log-opt max-size=20m --log-opt max-file=3 "$repo:$version" >> "$log" 2>&1 && answers "/api/health?db=1"; then
  docker update --restart no "$old" >/dev/null 2>&1 || true
  keep="$(docker container inspect "$old" --format '{{.Config.Image}}')"
  docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | grep -vF -e "$repo:$version" -e "$keep" |
    xargs -r docker rmi >/dev/null 2>&1 || true
  find "$backups" -name 'm9m-*.dump' | sort -r | tail -n +11 | xargs -r rm -f
  say "Live: $version"
  exit 0
fi

docker logs --tail 200 "$app" >> "$log" 2>&1 || true
say "The new version was not healthy. Bringing the old one back"
put_back
answers "/login" && stop "the old version is live again. The full log is on the server in $log"
stop "the old version did not come back either. The site needs a look now."
