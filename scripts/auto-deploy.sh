set -euo pipefail

stop() { printf 'Stopped: %s\n' "$1" >&2; exit 1; }

main() {
  local version="${SSH_ORIGINAL_COMMAND:-${1:-}}"
  local log_dir="$HOME/m9m-backups"
  local log status

  cd "$(dirname "$0")/.."
  if [ "$version" = "check" ]; then
    echo "ready"
    return 0
  fi
  [[ "$version" =~ ^[0-9a-f]{40}$ ]] || stop "this key can only update M9M."

  exec 9> "$HOME/.m9m-deploy.lock"
  flock -w 2400 9 || stop "another update is still running."

  git fetch --quiet origin main
  git merge-base --is-ancestor "$version" origin/main || stop "this version is not on the main branch."
  if [ "$version" != "$(git rev-parse HEAD)" ] && git merge-base --is-ancestor "$version" HEAD; then
    echo "A newer version is already on the server."
    return 0
  fi
  git merge --quiet --ff-only "$version" || stop "the code on the server was changed by hand."

  mkdir -p "$log_dir"
  chmod 700 "$log_dir"
  log="$log_dir/last-deploy.log"
  status=0
  bash scripts/deploy.sh < /dev/null 2>&1 | tee "$log" | grep --line-buffered -E '^(==>|Stopped:)' || status="${PIPESTATUS[0]}"
  [ "$status" = 0 ] || stop "the update failed. The full log is on the server in $log"
}

main "$@"
exit
