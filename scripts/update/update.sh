#!/usr/bin/env bash
# Brings a repository made with a Deploy button to another release. The update workflow
# (scripts/update/workflow.yml, kept in that repository as .github/workflows/update.yml) fetches the
# release's tag as TAG and runs this file out of that tag, so an update always follows the steps of
# the release it brings in and the workflow itself never has to change.
#
# A Deploy button copies one app's directory (apps/cloudflare or apps/vercel) to the root of a new
# repository, with a history of its own. So this replaces the files there with that directory at TAG:
#   - .github/ is left alone (the update workflow lives there, and the token Actions gives a workflow
#     may not write workflow files), but for .github/udonarium-axe-backend-version, where the
#     release the repository is at is written.
#   - Cloudflare: what the installer and Cloudflare wrote into wrangler.jsonc (the Worker's name, the
#     origins, the bucket) is carried into the new file (carry-wrangler.mjs).
#   - Files the installer added, which no release has (a README, say), are kept.
# A push to the default branch is what deploys: Workers Builds on Cloudflare, the Git integration on
# Vercel. The commit is authored as the person who ran the workflow: Vercel's Hobby plan does not
# deploy a private repository's commit by an author who is not the team's owner.
#
# What the installer changed is found by comparing with the base, what the files were when the
# repository last matched this upstream:
#   - the release it was last brought to (.github/udonarium-axe-backend-version, or else the last
#     update's commit message), fetched as a tag;
#   - or else, on the first update, the upstream's commit whose app directory the button copied,
#     found by comparing the repository's first commit with the upstream's history.
# When the code, or a part of wrangler.jsonc that is not carried, differs from the base, or when no
# base can be found, the default branch is left as it is and the update is pushed as a branch for a
# pull request, because replacing the files would drop those changes.
#
# Environment: TAG (fetched already), UPSTREAM (owner/name), GH_TOKEN (for gh), RUNNER_TEMP,
# GITHUB_STEP_SUMMARY, and Actions' own GITHUB_REPOSITORY, GITHUB_REF_NAME, GITHUB_ACTOR(_ID).
set -eo pipefail

subject="chore: update to udonarium_axe_backend $TAG"
branch="update/$TAG"
marker=.github/udonarium-axe-backend-version
upstream_url="https://github.com/$UPSTREAM.git"
keep=(':(exclude)wrangler.jsonc' ':(exclude).github')
summary() { echo "$1" >> "$GITHUB_STEP_SUMMARY"; }

if [ -f wrangler.jsonc ] && [ ! -d apps ]; then
  app=cloudflare
elif [ -f vercel.json ] && [ ! -d apps ]; then
  app=vercel
else
  echo '::error::Deployボタンで作ったリポジトリではありません。フォークしたリポジトリは、GitHubの「Sync fork」で新しくしてください'
  exit 1
fi

default=$(git ls-remote --symref origin HEAD | awk '$1 == "ref:" { sub("refs/heads/", "", $2); print $2; exit }')
if [ -z "$default" ]; then default=main; fi
if [ -n "$GITHUB_REF_NAME" ] && [ "$GITHUB_REF_NAME" != "$default" ]; then
  echo "::error::「Use workflow from」で $GITHUB_REF_NAME が選ばれています。既定のブランチ（$default）を選んで、動かし直してください"
  exit 1
fi

if [ -n "$GITHUB_ACTOR" ] && [ -n "$GITHUB_ACTOR_ID" ]; then
  git config user.name "$GITHUB_ACTOR"
  git config user.email "${GITHUB_ACTOR_ID}+${GITHUB_ACTOR}@users.noreply.github.com"
else
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
fi

# The base. `base` is a tree-ish of the app's directory; empty when none can be found.
base=''
why=''
version='v[0-9]+\.[0-9]+\.[0-9]+'
prev=''
if [ -f "$marker" ]; then prev=$(grep -Eo -m 1 "^$version\$" "$marker" || true); fi
if [ -z "$prev" ]; then
  prev=$(git log -1 --format=%B --grep="chore: update to udonarium_axe_backend v[0-9]" HEAD \
    | grep -Eo "chore: update to udonarium_axe_backend $version" | grep -Eo "$version" | head -n 1 || true)
fi
if [ -n "$prev" ]; then
  if git rev-parse -q --verify "refs/tags/$prev" > /dev/null \
    || git fetch -q --no-tags --depth 1 "$upstream_url" "refs/tags/$prev:refs/tags/$prev" 2> /dev/null; then
    base="$prev:apps/$app"
  else
    why="前に取り込んだ版（$prev）を読めなかったので、変更があるかを確かめられませんでした。"
  fi
else
  # The first update: which of the upstream's commits did the button copy?
  root=$(git rev-list --max-parents=0 HEAD | tail -n 1)
  # The tags were fetched without their history, which this needs: ask for all of it.
  deepen=()
  if [ "$(git rev-parse --is-shallow-repository)" = true ]; then deepen=(--unshallow); fi
  if git fetch -q --no-tags "${deepen[@]}" "$upstream_url" HEAD 2> /dev/null; then
    for commit in $(git rev-list FETCH_HEAD -- "apps/$app"); do
      if git diff --quiet "$commit:apps/$app" "$root" -- . "${keep[@]}"; then
        base="$commit:apps/$app"
        break
      fi
    done
  fi
  if [ -z "$base" ]; then
    why='このリポジトリの最初のコミットが、元のリポジトリのどの時点とも一致しないので、変更があるかを確かめられませんでした。'
  fi
fi

# What the installer did since the base: files they added are kept; anything else is a change.
changed=no
added=()
if [ -z "$base" ]; then
  changed=yes
else
  while IFS=$'\t' read -r status path; do
    [ -n "$status" ] || continue
    if [ "$status" = A ]; then
      added+=("$path")
    else
      changed=yes
      why='このリポジトリのコードが、前に取り込んだ版から変わっています。'
    fi
  done < <(git diff --name-status --no-renames "$base" HEAD -- . "${keep[@]}")
fi

if [ "$app" = cloudflare ]; then
  cp wrangler.jsonc "$RUNNER_TEMP/wrangler.current.jsonc"
  if [ -n "$base" ]; then git show "$base/wrangler.jsonc" > "$RUNNER_TEMP/wrangler.base.jsonc"; fi
fi
git rm -q -r -- . ':(exclude).github'
git archive "$TAG" "apps/$app" | tar -x --strip-components=2
for path in "${added[@]}"; do
  if [ -e "$path" ]; then
    # The release has a file of the same name now: theirs would be lost.
    changed=yes
    why="${why}あなたが足したファイル（$path）と同じ名前のファイルが、新しい版にあります。"
  else
    git checkout -q HEAD -- "$path"
  fi
done
if [ "$app" = cloudflare ]; then
  git show "$TAG:scripts/update/carry-wrangler.mjs" > "$RUNNER_TEMP/carry-wrangler.mjs"
  if [ -n "$base" ]; then
    uncarried=$(node "$RUNNER_TEMP/carry-wrangler.mjs" "$RUNNER_TEMP/wrangler.current.jsonc" wrangler.jsonc "$RUNNER_TEMP/wrangler.base.jsonc")
  else
    uncarried=$(node "$RUNNER_TEMP/carry-wrangler.mjs" "$RUNNER_TEMP/wrangler.current.jsonc" wrangler.jsonc)
  fi
  if [ -n "$uncarried" ]; then
    changed=yes
    why="${why}wrangler.jsoncの次のところが、前に取り込んだ版から変わっていて、新しい版には引き継がれません: $(echo "$uncarried" | paste -sd ' ' -)。"
  fi
fi
mkdir -p .github
echo "$TAG" > "$marker"
git add -A

if git diff --cached --quiet; then
  summary "すでに $TAG と同じ中身です。変えたものはありません。"
  exit 0
fi
git commit -q -m "$subject"

if [ "$changed" = yes ]; then
  # A branch from an earlier run may hold what the installer has put on it since: never overwrite it.
  if git fetch -q --no-tags origin "refs/heads/$branch" 2> /dev/null; then
    if ! git diff --quiet FETCH_HEAD HEAD; then
      echo "::error::$branch のブランチがすでにあり、今回の更新と中身が違います。そのブランチのPull Requestをマージするか、要らなければブランチを消してから、動かし直してください"
      exit 1
    fi
  else
    git push origin "HEAD:refs/heads/$branch"
  fi
  body="${why}$TAG のファイルで入れ替えると、その変更は消えます。差分を確かめて、残したい変更が無ければマージしてください。残したい変更があれば、このブランチに足してからマージしてください。マージすると、新しい版がデプロイされます。"
  url=$(gh pr list --head "$branch" --state open --json url --jq '.[0].url // empty' 2> /dev/null || true)
  if [ -z "$url" ]; then
    url=$(gh pr create --base "$default" --head "$branch" --title "$subject" --body "$body" || true)
  fi
  if [ -n "$url" ]; then
    where="Pull Request（$url）"
  else
    where='Pull Request'
    echo "::warning::Pull Requestを作れませんでした。https://github.com/$GITHUB_REPOSITORY/compare/$default...$branch?expand=1 を開いて「Create pull request」を押すと、作れます。次からワークフローに作らせるには、リポジトリの Settings → Actions → General の「Allow GitHub Actions to create and approve pull requests」にチェックを入れてください"
  fi
  summary "${why}$TAG を $default に入れずに、$branch のブランチにしました。${where}で差分を確かめて、マージしてください。"
  echo "::error::${why}$TAG を $default に入れずに、$branch のブランチにしました。${where}で差分を確かめてマージしてください"
  exit 1
fi

git push origin "HEAD:refs/heads/$default"
summary "$TAG を取り込みました。数分で、新しい版がデプロイされます。"
