set -euo pipefail

target="${1:-}"
owner_email="${2:-}"
container="${M9M_CONTAINER:-m9m-app}"
key_name="m9m-deploy"

say() { printf '\n==> %s\n' "$1"; }
stop() { printf '\nStopped: %s\n' "$1" >&2; exit 1; }

[ -n "$target" ] || stop "say how you log in to the server: bash scripts/setup-auto-deploy.sh user@server you@example.com"
[[ "$owner_email" =~ ^[A-Za-z0-9._%+@-]*$ ]] || stop "that email address does not look right."
cd "$(dirname "$0")/.."
gh auth status >/dev/null 2>&1 || stop "sign in to GitHub first with: gh auth login"
repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"

work="$(mktemp -d /tmp/m9m.XXXXXX)"
finish() {
  ssh -o ControlPath="$work/c" -O exit "$target" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap finish EXIT
server() { ssh -o ControlMaster=auto -o ControlPath="$work/c" -o ControlPersist=60m -o ServerAliveInterval=30 "$@"; }

say "Connecting to the server"
folder="$(server "$target" "docker inspect $container --format '{{index .Config.Labels \"com.docker.compose.project.working_dir\"}}'")" ||
  stop "could not log in, or $container is not running there."
[[ "$folder" =~ ^/[A-Za-z0-9._/-]+$ ]] || stop "the folder of M9M was not found on the server."
echo "M9M is in $folder"

say "Updating the server to the newest version"
server -t "$target" "cd $folder && git pull --ff-only origin main && bash scripts/deploy.sh $owner_email" ||
  stop "the update did not finish. Automatic updates were not turned on."

say "Making a key that can only update M9M"
ssh-keygen -q -t ed25519 -N "" -C "$key_name" -f "$work/key"
line="command=\"bash $folder/scripts/auto-deploy.sh\",restrict $(cat "$work/key.pub")"
printf '%s\n' "$line" | server "$target" "umask 077; mkdir -p ~/.ssh; touch ~/.ssh/authorized_keys; new=\$(cat); old=\$(grep -v ' $key_name\$' ~/.ssh/authorized_keys || true); printf '%s\n' \"\$old\" \"\$new\" | sed '/^\$/d' > ~/.ssh/authorized_keys.new && cat ~/.ssh/authorized_keys.new > ~/.ssh/authorized_keys && rm ~/.ssh/authorized_keys.new"

setting() { ssh -G "$target" | sed -n "s/^$1 //p" | head -n 1; }
host="$(setting hostname)"
port="$(setting port)"
address="ssh://$(setting user)@$host:$port"
known="$host"
[ "$port" = 22 ] || known="[$host]:$port"
ssh-keygen -F "$known" | grep -v '^#' > "$work/known_hosts" || stop "this computer does not know the server yet."

answer="$(ssh -F /dev/null -i "$work/key" -o IdentitiesOnly=yes -o IdentityAgent=none -o BatchMode=yes \
  -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$work/known_hosts" "$address" check)" ||
  stop "the server did not accept the new key."
[ "$answer" = "ready" ] || stop "the new key did not reach the update script."

say "Giving the key to GitHub"
gh api --silent -X PUT "repos/$repo/environments/production" --input - <<'J'
{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
J
policies="repos/$repo/environments/production/deployment-branch-policies"
gh api "$policies" --jq '.branch_policies[].name' | grep -qx main ||
  gh api --silent -X POST "$policies" -f name=main
gh secret set DEPLOY_KEY --repo "$repo" --env production < "$work/key"
gh secret set DEPLOY_KNOWN_HOSTS --repo "$repo" --env production < "$work/known_hosts"
printf '%s' "$address" | gh secret set DEPLOY_TARGET --repo "$repo" --env production
gh variable set AUTO_DEPLOY --repo "$repo" --body on
gh workflow enable check-site.yml --repo "$repo" 2>/dev/null || true

say "Done. From now on, every push to main updates the live site."
