#!/bin/sh
set -eu
pidfile=$1
shift
umask 077
printf '%s\n' "$$" > "$pidfile.tmp"
mv "$pidfile.tmp" "$pidfile"
exec tirion "$@"
