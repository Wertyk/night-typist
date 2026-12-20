#!/bin/sh
# Called by the worktree-local launcher with an absolute virtualenv and target options.
set -eu
bin=$1 file=$2
shift 2
export PATH="$bin:$PATH"
if "$bin/witness" preview --help >/dev/null 2>&1; then
  exec "$bin/witness" preview --repo "$PWD" --file "$file" "$@"
fi
# Until preview ships, judge a disposable commit, never the Typist's checkout.
case "/$file/" in *'/../'*|*'//'*) exit 2;; esac
git ls-files --error-unmatch -- "$file" >/dev/null
if ! grep -q '^from __future__ import annotations' "$file"; then
  echo "REJECTED: add 'from __future__ import annotations' right after the module docstring"
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base=$(git rev-parse HEAD)
git clone -q --shared --no-checkout "$PWD" "$tmp/repo"
git -C "$tmp/repo" checkout -q --detach "$base"
cp "./$file" "$tmp/repo/$file"
cd "$tmp/repo"
git -c user.name=Preview -c user.email=preview@localhost commit -qam preview || { echo 'NOTHING CHANGED'; exit 1; }
status=0
"$bin/witness" certify --repo "$PWD" --base "$base" --head "$(git rev-parse HEAD)" --file "$file" "$@" > "$tmp/result" || status=$?
node -e 'const c=JSON.parse(require("node:fs").readFileSync(process.argv[1]));console.log(c.verdict.replace("_"," ").toUpperCase());for(const r of c.reasons) console.log("-",r.code,r.function||"",r.message)' "$tmp/result"
exit "$status"
