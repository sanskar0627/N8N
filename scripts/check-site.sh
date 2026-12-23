set -uo pipefail

site="${1:?Give the address of the site}"
sentry_host="o4511943031062528.ingest.us.sentry.io"
sentry_project="4511943049412608"
sentry_key="e20216a85d7822af3c8f11002446a596"
reason=""

for attempt in 1 2 3; do
  status="$(curl --silent --show-error --max-time 20 --output /dev/null --write-out '%{http_code}' "$site/api/health?db=1" 2>/dev/null)"
  if [ "$status" = "200" ]; then
    echo "$site is up"
    exit 0
  fi
  case "$status" in
    000) reason="it did not answer" ;;
    503) reason="the database cannot be reached" ;;
    *) reason="it answered with status $status" ;;
  esac
  echo "Attempt $attempt: $reason"
  [ "$attempt" = 3 ] || sleep "${PAUSE_SECONDS:-20}"
done

event_id="$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
printf '%s\n' \
  "{\"event_id\":\"$event_id\"}" \
  '{"type":"event"}' \
  "{\"event_id\":\"$event_id\",\"platform\":\"other\",\"level\":\"fatal\",\"environment\":\"production\",\"message\":\"M9M is down: $reason\",\"tags\":{\"site_event\":\"down\"},\"fingerprint\":[\"site-down\",\"$(date -u +%Y%m%d%H)\"]}" |
  curl --silent --show-error --fail --max-time 20 --output /dev/null \
    --header "Content-Type: application/x-sentry-envelope" --data-binary @- \
    "${SENTRY_ADDRESS:-https://$sentry_host}/api/$sentry_project/envelope/?sentry_version=7&sentry_key=$sentry_key" &&
  echo "Reported to Sentry"
exit 1
