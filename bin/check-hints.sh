#!/bin/sh
# Called by the worktree-local launcher with an absolute virtualenv and target options.
set -eu
bin=$1
case "$2" in "$PWD"/*) file=${2#"$PWD"/};; *) exit 2;; esac
case "/$file/" in *'/../'*|*'//'*) exit 2;; esac
shift 2
export PATH="$bin:$PATH"
if "$bin/witness" preview --help >/dev/null 2>&1; then
  exec "$bin/witness" preview --repo "$PWD" --file "$PWD/$file" "$@"
fi
# Until preview ships, judge a disposable commit, never the Typist's checkout.
git --literal-pathspecs ls-files --error-unmatch -- "$PWD/$file" >/dev/null
if ! grep -q '^from __future__ import annotations' -- "$PWD/$file"; then
  echo "REJECTED: add 'from __future__ import annotations' right after the module docstring"
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
source_dir=$PWD
git clone -q --shared --no-checkout -- . "$tmp/repo"
cd "$tmp/repo"
git checkout -q --detach HEAD
base=$(git rev-parse --verify HEAD)
# Test and source selections are absolute in the original worktree. Rebind
# those operands to this checkout, keeping spaces and each argument intact.
for arg do
  shift
  case "$arg" in "$source_dir"|"$source_dir"/*) arg=$PWD${arg#"$source_dir"};; esac
  set -- "$@" "$arg"
done
cp -- "$source_dir/$file" "$PWD/$file"
git -c user.name=Preview -c user.email=preview@localhost commit -qam preview || { echo 'NOTHING CHANGED'; exit 1; }
status=0
"$bin/witness" certify --repo "$PWD" --base "$base" --head "$(git rev-parse --verify HEAD)" --file "$PWD/$file" "$@" > "$tmp/result" || status=$?
node -e 'const c=JSON.parse(require("node:fs").readFileSync(process.argv[1]));console.log(c.verdict.replace("_"," ").toUpperCase());for(const r of c.reasons) console.log("-",r.code,r.function||"",r.message)' -- "$tmp/result"
exit "$status"
