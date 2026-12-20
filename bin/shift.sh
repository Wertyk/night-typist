#!/bin/bash
set +x
set -eu
# Only the shift process needs the fork credentials, not the supervisor's helpers.
export -n GITHUB_TOKEN
config=${1:?usage: bin/shift.sh config [shift-id]}
shift_id=${2:-$(date -u +%F)}
[[ $shift_id =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || { echo 'Invalid shift id' >&2; exit 2; }
# Capture only a successful lookup. Keep credentials out of argv and helper environments.
if [[ -z ${GITHUB_TOKEN:-} ]]; then
  GITHUB_TOKEN=$(security find-generic-password -s night-typist-forks -w 2>/dev/null) || GITHUB_TOKEN=
fi
# Parse only this assignment. Never execute the contents of .env.
if [[ -z ${GITHUB_TOKEN:-} && -f .env ]]; then
  assignment="^[[:space:]]*(export[[:space:]]+)?GITHUB_TOKEN[[:space:]]*=[[:space:]]*['\"]?([^'\"[:space:]#]+)['\"]?[[:space:]]*(#.*)?$"
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ $line =~ $assignment ]]; then
      GITHUB_TOKEN=${BASH_REMATCH[2]}
      echo 'WARN: using GITHUB_TOKEN from .env. The Typist could read this file.' >&2
      break
    fi
  done < .env
fi
mkdir -p "runs/$shift_id"
caffeinate -dimsu -w "$$" &
child=
trap 'if [[ -n "$child" ]]; then kill -TERM "$child" 2>/dev/null || :; wait "$child" || :; fi; exit 0' TERM INT
for ((restarts=0; ; restarts++)); do
  GITHUB_TOKEN=${GITHUB_TOKEN-} node apps/night-shift/src/cli.ts start --config "$config" --shift "$shift_id" &
  child=$!
  if wait "$child"; then exit 0; else status=$?; fi
  child=
  if ((status == 1 || status == 2)); then exit "$status"; fi
  printf '%s exit %d\n' "$(date -u +%FT%TZ)" "$status" >> "runs/$shift_id/crashes.log"
  if ((restarts >= 50)); then exit "$status"; fi
  sleep 5
done
