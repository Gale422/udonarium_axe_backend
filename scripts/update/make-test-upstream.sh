#!/usr/bin/env bash
# Makes a throwaway upstream to try the update workflow against the real GitHub, Cloudflare and
# Vercel, before a release carries it (see development/ci.md, "更新のしくみを実物で確かめる").
#
#   scripts/update/make-test-upstream.sh <owner>/<name>     … needs gh, signed in as <owner>
#
# The repository it makes (or overwrites) is public, because a Deploy button and the update workflow
# both read the upstream without signing in. It holds this working tree's two apps and
# scripts/update/, and three test releases:
#   main = v9.0.0   what a Deploy button pointed at this repository copies
#   v9.1.0          the greeting at / names the release, so a deploy can be seen from a browser
#   v9.2.0          the same, and the Cloudflare app gains a Durable Object class with a migration,
#                   to see what going back to v9.1.0 does
set -euo pipefail

repo="${1:?usage: make-test-upstream.sh <owner>/<name>}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cd "$root"
git ls-files -z apps/cloudflare apps/vercel | while IFS= read -r -d '' file; do
  [ -e "$file" ] || continue
  mkdir -p "$work/$(dirname "$file")"
  cp "$file" "$work/$file"
done
mkdir -p "$work/scripts"
cp -r scripts/update "$work/scripts/update"
echo "Temporary copy of parts of Xelltis/udonarium_axe_backend, to try its update workflow. Not for use." > "$work/README.md"

cd "$work"
git init -q -b main
release() {
  git add -A
  git -c user.name=test -c user.email=test@example.com commit -q -m "release $1"
  git tag "v$1"
}
greet() {
  sed -i "s/Hello udonarium-axe-backend![^']*'/Hello udonarium-axe-backend! (test release $1)'/" apps/cloudflare/src/index.ts
  sed -i "s/Hello udonarium-backend-vercel![^']*'/Hello udonarium-backend-vercel! (test release $1)'/" apps/vercel/src/http/routes/root.ts
}

release 9.0.0
git checkout -q --detach

greet 9.1.0
release 9.1.0

greet 9.2.0
cat > apps/cloudflare/src/update-probe.ts <<'TS'
import { DurableObject } from 'cloudflare:workers';

// Exists only in the test release, to give it a migration an earlier release does not have.
export class ProbeDurableObject extends DurableObject {}
TS
echo "export { ProbeDurableObject } from './update-probe';" >> apps/cloudflare/src/index.ts
sed -i 's|^\(    { "tag": "v3", .*\)$|\1\n    { "tag": "probe", "new_sqlite_classes": ["ProbeDurableObject"] },|' apps/cloudflare/wrangler.jsonc
grep -q '"tag": "probe"' apps/cloudflare/wrangler.jsonc
release 9.2.0

# An existing repository is overwritten only when it is one this script made.
about='Temporary: trying the update workflow of udonarium_axe_backend'
if existing=$(gh repo view "$repo" --json description --jq .description 2> /dev/null); then
  if [ "$existing" != "$about" ]; then
    echo "$repo already exists and was not made by this script (its description differs). Not touching it." >&2
    exit 1
  fi
else
  gh repo create "$repo" --public --description "$about" > /dev/null
fi
git push -q --force "https://github.com/$repo.git" main:main v9.0.0 v9.1.0 v9.2.0
for version in 9.0.0 9.1.0 9.2.0; do
  gh release view "v$version" --repo "$repo" > /dev/null 2>&1 \
    || gh release create "v$version" --repo "$repo" --title "v$version" --notes 'test release' > /dev/null
done

encoded="https%3A%2F%2Fgithub.com%2F${repo/\//%2F}%2Ftree%2Fmain%2Fapps%2Fvercel"
cat <<TXT
Made https://github.com/$repo (main = v9.0.0; releases v9.0.0, v9.1.0, v9.2.0).

Deploy to Cloudflare:
  https://deploy.workers.cloudflare.com/?url=https://github.com/$repo/tree/main/apps/cloudflare
Deploy with Vercel (the room server's variables):
  https://vercel.com/new/clone?repository-url=$encoded&env=ACCESS_CONTROL_ALLOW_ORIGIN,DISCORD_CLIENT_ID,DISCORD_CLIENT_SECRET,SESSION_SECRET

In each repository a button makes: add .github/workflows/update.yml (scripts/update/workflow.yml), and
set the Actions variable AXE_BACKEND_UPSTREAM to $repo, so that the workflow reads this upstream.
TXT
