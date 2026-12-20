#!/bin/bash
set +x
set -eu
# Only the shift process needs the fork credentials, not the supervisor's helpers.
export -n GITHUB_TOKEN
detach=false
if [[ ${1:-} == --detach ]]; then
  detach=true
  shift
fi
if [[ -z ${1:-} || $1 == --detach || $# -gt 2 ]]; then
  echo 'usage: bin/shift.sh [--detach] config [shift-id]' >&2
  exit 2
fi
config=$1
shift_id=${2:-$(date -u +%F)}
[[ $shift_id =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || { echo 'Invalid shift id' >&2; exit 2; }

prompt_token() {
  IFS= read -r -s -p 'GITHUB_TOKEN: ' GITHUB_TOKEN || GITHUB_TOKEN=
  printf '\n' >&2
}

if [[ -z ${GITHUB_TOKEN:-} ]]; then
  if [[ -t 0 ]]; then
    prompt_token
  elif { exec 3<>/dev/tty; } 2>/dev/null; then
    # Redirected stdin doesn't necessarily mean there's no terminal.
    prompt_token <&3 2>&3
    exec 3>&-
  elif [[ -f .env ]]; then
    # Parse only this assignment. Never execute the contents of .env.
    assignment="^[[:space:]]*(export[[:space:]]+)?GITHUB_TOKEN[[:space:]]*=[[:space:]]*['\"]?([^'\"[:space:]#]+)['\"]?[[:space:]]*(#.*)?$"
    while IFS= read -r line || [[ -n "$line" ]]; do
      if [[ $line =~ $assignment ]]; then
        GITHUB_TOKEN=${BASH_REMATCH[2]}
        echo 'WARN: using GITHUB_TOKEN from .env. The Typist could read this file.' >&2
        break
      fi
    done < .env
  fi
fi
[[ -n ${GITHUB_TOKEN:-} ]] || { echo 'GITHUB_TOKEN is required' >&2; exit 2; }

if [[ $detach == true ]]; then
  mkdir -p .local
  log=".local/$shift_id.out"
  # Give the supervisor its own process group and ignore hangups even before nohup execs.
  trap '' HUP
  set -m
  {
    GITHUB_TOKEN=$GITHUB_TOKEN nohup /bin/bash "$0" "$config" "$shift_id" &
    pid=$!
  } </dev/null >>"$log" 2>&1
  printf 'Shift %s started (PID %s)\nFollow: tail -f %s\nStop: kill -TERM %s\n' "$shift_id" "$pid" "$log" "$pid"
  exit 0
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
