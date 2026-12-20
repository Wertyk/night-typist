#!/bin/bash
set -eu
# Only the shift process needs the fork credentials, not the supervisor's helpers.
export -n GITHUB_TOKEN
config=${1:?usage: bin/shift.sh config}
shift_id=$(date -u +%F)
mkdir -p "runs/$shift_id"
caffeinate -dimsu -w "$$" &
child=
trap 'if [[ -n "$child" ]]; then kill -TERM "$child" 2>/dev/null || :; wait "$child" || :; fi; exit 0' TERM INT
for ((restarts=0; ; restarts++)); do
  GITHUB_TOKEN=${GITHUB_TOKEN-} node apps/night-shift/src/cli.ts start --config "$config" --shift "$shift_id" &
  child=$!
  if wait "$child"; then exit 0; else status=$?; fi
  child=
  printf '%s exit %d\n' "$(date -u +%FT%TZ)" "$status" >> "runs/$shift_id/crashes.log"
  if ((restarts >= 50)); then exit "$status"; fi
  sleep 5
done
