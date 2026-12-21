#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "::error::$*" >&2
  exit 1
}

repo="repos/$GITHUB_REPOSITORY"
branch="release/starters-duxt-$DUXT_VERSION"
title="chore(starters): use duxt $DUXT_VERSION"
range="^$DUXT_VERSION"

[[ "$RELEASE_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid release revision: $RELEASE_SHA"
git fetch --no-tags --depth=1 origin "$RELEASE_SHA"
git fetch --no-tags --depth=1 origin main
main=$(git rev-parse FETCH_HEAD)
if [[ $(git show "$main:packages/duxt/package.json" | jq -er .version) != "$DUXT_VERSION" ]]; then
  echo "main has advanced beyond duxt $DUXT_VERSION."
  exit 0
fi

paths=$(git ls-tree -r --name-only -z "$RELEASE_SHA" -- starters/ |
  jq -Rsc 'split("\u0000") | map(select(test("^starters/[^/]+/package\\.json$")))')
already_bumped=true
additions=()
while IFS= read -r -d '' path; do
  if ! git show "$main:$path" 2>/dev/null |
      jq -e --arg range "$range" '.dependencies["@kirchdev/duxt"] == $range' >/dev/null; then
    already_bumped=false
  fi
  manifest=$(git show "$RELEASE_SHA:$path")
  if jq -e --arg range "$range" '.dependencies["@kirchdev/duxt"] == $range' <<< "$manifest" >/dev/null; then
    continue
  fi
  contents=$(jq --arg range "$range" '.dependencies["@kirchdev/duxt"] = $range' <<< "$manifest" | base64 -w0)
  additions+=("$(jq -cn --arg path "$path" --arg contents "$contents" '{path: $path, contents: $contents}')")
done < <(jq -jr '.[] | ., "\u0000"' <<< "$paths")

if [[ "$already_bumped" == true || "${#additions[@]}" == 0 ]]; then
  echo "No starter ranges to update for duxt $DUXT_VERSION."
  exit 0
fi

pull=$(gh api --method GET "$repo/pulls" --paginate --slurp   -f head="${GITHUB_REPOSITORY%%/*}:$branch" -f base=main -f state=all |
  jq -c 'add | (map(select(.state == "open" or .merged_at))[0] // .[0] // {})')
number=$(jq -r '.number // empty' <<< "$pull")
url=$(jq -r '.html_url // empty' <<< "$pull")
if [[ -n "$url" ]]; then
  echo "Found starter pull request: $url"
fi
if jq -e '.merged_at' <<< "$pull" >/dev/null; then
  echo "$url already merged."
  exit 0
fi
if [[ -n "$number" ]] && jq -e '.state == "closed"' <<< "$pull" >/dev/null; then
  fail "$url is closed. Reopen it to complete the starter update."
fi

head=$(gh api "$repo/git/matching-refs/heads/$branch" |
  jq -r --arg ref "refs/heads/$branch" '.[] | select(.ref == $ref) | .object.sha')
if [[ -z "$head" ]]; then
  head=$(gh api --method POST "$repo/git/refs" -f ref="refs/heads/$branch" -f sha="$RELEASE_SHA" --jq .object.sha)
fi

if [[ "$head" == "$RELEASE_SHA" ]]; then
  # GitHub signs createCommitOnBranch and only advances the expected ref.
  # shellcheck disable=SC2016 # GraphQL variables are expanded by GitHub.
  query='mutation($input: CreateCommitOnBranchInput!) {
    createCommitOnBranch(input: $input) { commit { oid signature { isValid } } }
  }'
  head=$(printf '%s\n' "${additions[@]}" |
    jq -s --arg query "$query" --arg repo "$GITHUB_REPOSITORY" --arg branch "$branch"       --arg sha "$RELEASE_SHA" --arg title "$title" '{
        query: $query,
        variables: {input: {
          branch: {repositoryNameWithOwner: $repo, refName: $branch},
          expectedHeadOid: $sha,
          message: {headline: $title},
          fileChanges: {additions: .}
        }}
      }' |
    gh api graphql --input - |
    jq -er '.data.createCommitOnBranch.commit | select(.signature.isValid) | .oid') ||
    fail "Could not create a verified starter commit on $branch."
else
  # A previous attempt can stop after committing and before creating the pull request.
  gh api "$repo/commits/$head" |
    jq -e --arg sha "$RELEASE_SHA" --arg title "$title" '
      [.parents[].sha] == [$sha] and .commit.message == $title and
      .commit.verification.verified and .author.login == "kirchdev-release[bot]"' >/dev/null ||
    fail "Unexpected commit $head on $branch ${url:+($url)}."
fi

if [[ -z "$number" ]]; then
  pull=$(gh api --method POST "$repo/pulls" -f head="$branch" -f base=main -f title="$title"     -f body="Update the starter manifests to use the published @kirchdev/duxt@$DUXT_VERSION.")
  url=$(jq -er .html_url <<< "$pull")
  echo "Opened starter pull request: $url"
  number=$(jq -er .number <<< "$pull")
fi

echo "Waiting for required checks on $url at $head."
# Code scanning is a separate ruleset rule from required status checks.
required=$(gh api "$repo/rules/branches/main" |
  jq -c '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context] +
    ["CodeQL / Gate"] | unique') || fail "Could not read the required checks for $url."

for ((attempt = 0; attempt < 80; attempt++)); do
  pull=$(gh pr view "$number" --repo "$GITHUB_REPOSITORY" --json headRefOid,state,statusCheckRollup) ||
    fail "Could not read checks for $url."
  [[ "$(jq -er .headRefOid <<< "$pull")" == "$head" ]] ||
    fail "$url changed head while waiting for checks on $head. Review and merge it manually."
  state=$(jq -er .state <<< "$pull")
  case "$state" in
    MERGED)
      echo "$url already merged."
      exit 0
      ;;
    OPEN) ;;
    *) fail "$url is $state. Review and merge it manually." ;;
  esac

  checks=$(jq -c --argjson required "$required" '
    (.statusCheckRollup // [] | map({name: (.name // .context),
      state: ((.conclusion | select(. != "")) // .state // .status)})) as $checks |
    [$required[] as $name | {name: $name, states: [$checks[] | select(.name == $name) | .state]}]
  ' <<< "$pull")
  if jq -e 'any(.[].states[]; IN("FAILURE", "ERROR", "CANCELLED", "TIMED_OUT",
      "ACTION_REQUIRED", "STARTUP_FAILURE", "STALE"))' <<< "$checks" >/dev/null; then
    echo "$checks"
    fail "A required check failed for $url at $head. Resolve the checks and merge it manually."
  fi
  if jq -e 'all(.[]; (.states | length > 0) and all(.states[]; IN("SUCCESS", "NEUTRAL", "SKIPPED")))'       <<< "$checks" >/dev/null; then
    if gh pr merge "$number" --repo "$GITHUB_REPOSITORY" --merge --match-head-commit "$head"; then
      exit 0
    fi
    fail "GitHub refused to merge $url at $head. Resolve any required approvals or rules and merge it manually."
  fi
  sleep 15
done

fail "Timed out waiting for required checks on $url at $head. Review the checks and merge it manually."
