#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "::error::$*" >&2
  exit 1
}

repo="repos/$GITHUB_REPOSITORY"
branch_prefix="release/starters-duxt-$DUXT_VERSION"
title="chore(starters): use duxt $DUXT_VERSION"
range="^$DUXT_VERSION"

[[ "$RELEASE_SHA" =~ ^[0-9a-f]{40}$ ]] || fail "Invalid release revision: $RELEASE_SHA"

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

refresh_main() {
  git fetch --no-tags origin main
  main=$(git rev-parse FETCH_HEAD)
  main_version=$(git show "$main:packages/duxt/package.json" | jq -er .version)
  stale_paths=$(node scripts/stale-starters.mjs "$main" "$main_version")
}

finish() {
  refresh_main
  [[ "$stale_paths" == '[]' ]] ||
    fail "Starter ranges are still stale on main for duxt $main_version: $stale_paths. Rerun this job."
}

prepare_update() {
  refresh_main
  if [[ "$stale_paths" == '[]' ]]; then
    echo "No starter ranges to update for duxt $main_version."
    exit 0
  fi
  [[ "$main_version" == "$DUXT_VERSION" ]] ||
    fail "main carries duxt $main_version instead of $DUXT_VERSION. Stale starter manifests: $stale_paths"
  git merge-base --is-ancestor "$RELEASE_SHA" "$main" ||
    fail "main does not descend from $RELEASE_SHA. Stale starter manifests: $stale_paths"

  # A separate index gives us the exact mode and blob changes, without
  # touching the release checkout or relying on a truncated API diff.
  local -x GIT_INDEX_FILE="$scratch/index"
  local path contents blob mode
  git read-tree "$main"
  additions=()
  while IFS= read -r -d '' path; do
    contents=$(git show "$main:$path" |
      jq --arg range "$range" '.dependencies["@kirchdev/duxt"] = $range' | base64 -w0)
    blob=$(base64 --decode <<< "$contents" | git hash-object -w --stdin)
    mode=$(git --literal-pathspecs ls-tree --format='%(objectmode)' "$main" -- "$path")
    git update-index --cacheinfo "$mode,$blob,$path"
    additions+=("$(jq -cn --arg path "$path" --arg contents "$contents" '{path: $path, contents: $contents}')")
  done < <(jq -jr '.[] | ., "\u0000"' <<< "$stale_paths")
  desired_diff=$(git diff --cached --raw --no-abbrev --no-renames "$main" --)
}

read_head_diff() {
  git fetch --no-tags origin "$head" || fail "Could not fetch starter commit $head."
  head_diff=$(git diff-tree --no-commit-id --raw --no-abbrev --no-renames -r "$parent" "$head" --) ||
    fail "Could not read the diff for starter commit $head."
}

reuse_pull() {
  head=$(jq -er .head.sha <<< "$1") || return 1
  [[ "$head" =~ ^[0-9a-f]{40}$ ]] || return 1
  local commit
  commit=$(gh api "$repo/commits/$head") || fail "Could not verify starter commit $head."
  parent=$(jq -er --arg title "$title" '
    select(.commit.message == $title and .commit.verification.verified and
      .author.login == "kirchdev-release[bot]" and (.parents | length == 1)) |
    .parents[0].sha' <<< "$commit") || return 1
  git merge-base --is-ancestor "$parent" "$main" || return 1
  read_head_diff
  [[ "$head_diff" == "$desired_diff" ]]
}

open_pull() {
  local branch="$branch_prefix" refs query
  refs=$(gh api "$repo/git/matching-refs/heads/$branch")
  if jq -e --arg ref "refs/heads/$branch" 'any(.[]; .ref == $ref)' <<< "$refs" >/dev/null; then
    # Keep occupied refs intact. A replacement or follow-up gets its own ref.
    branch="$branch_prefix-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-$generation"
  fi
  gh api --method POST "$repo/git/refs" -f ref="refs/heads/$branch" -f sha="$main" --silent
  parent="$main"

  # GitHub signs createCommitOnBranch and only advances the expected ref.
  # shellcheck disable=SC2016 # GraphQL variables are expanded by GitHub.
  query='mutation($input: CreateCommitOnBranchInput!) {
    createCommitOnBranch(input: $input) { commit { oid signature { isValid } } }
  }'
  head=$(printf '%s\n' "${additions[@]}" |
    jq -s --arg query "$query" --arg repo "$GITHUB_REPOSITORY" --arg branch "$branch" \
      --arg sha "$parent" --arg title "$title" '{
        query: $query,
        variables: {input: {
          branch: {repositoryNameWithOwner: $repo, branchName: $branch},
          expectedHeadOid: $sha,
          message: {headline: $title},
          fileChanges: {additions: .}
        }}
      }' |
    gh api graphql --input - |
    jq -er '.data.createCommitOnBranch.commit | select(.signature.isValid) | .oid') ||
    fail "Could not create a verified starter commit on $branch."

  pull=$(gh api --method POST "$repo/pulls" -f head="$branch" -f base=main -f title="$title" \
    -f body="Update the starter manifests to use the published @kirchdev/duxt@$DUXT_VERSION.")
  [[ "$(jq -er .head.sha <<< "$pull")" == "$head" ]] ||
    fail "Starter branch $branch changed before the pull request opened at $head."
  echo "Opened starter pull request: $(jq -er .html_url <<< "$pull")"
}

wait_for_checks() {
  echo "Waiting for required checks on $url at $head."
  local deadline=$((SECONDS + 1200))
  local required status state checks
  # Branch rules only need Metadata read. CodeQL has a separate ruleset rule.
  if ! required=$(gh api "$repo/rules/branches/main" |
    jq -c '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[]] +
      [.[] | select(.type == "code_scanning") | .parameters.code_scanning_tools[] |
        select(.tool == "CodeQL") | {context: "CodeQL / Gate"}] | unique'); then
    fail "Could not read main's required checks for $url at $head. Rerun this job."
  fi
  [[ "$required" != '[]' ]] ||
    fail "main's rules listed no required checks for $url at $head. Review the rules and rerun this job."

  while (( SECONDS < deadline )); do
    status=$(gh api "$repo/pulls/$number") || fail "Could not read $url."
    [[ "$(jq -er .head.sha <<< "$status")" == "$head" ]] ||
      fail "$url changed head while waiting for checks on $head. Rerun the job."
    state=$(jq -er 'if .merged then "merged" else .state end' <<< "$status")
    case "$state" in
      merged)
        echo "$url already merged."
        finish
        exit 0
        ;;
      open) ;;
      *) fail "$url is $state. Rerun the job." ;;
    esac

    # Main's required contexts are check runs. This endpoint only needs Checks read.
    checks=$(gh api "$repo/commits/$head/check-runs?per_page=100" --paginate --slurp |
      jq -c --argjson required "$required" '
        [.[] | .check_runs[] | {name, app: .app.id,
          state: (if .status == "completed" then .conclusion else .status end)}] as $runs |
        [$required[] as $rule | {name: $rule.context, states: [$runs[] |
          select(.name == $rule.context and
            ($rule.integration_id == null or .app == $rule.integration_id)) | .state]}]
      ') || fail "Could not read check runs for $url at $head."
    if jq -e 'any(.[].states[]; IN("failure", "cancelled", "timed_out",
        "action_required", "startup_failure", "stale"))' <<< "$checks" >/dev/null; then
      echo "$checks"
      fail "A required check failed for $url at $head. Resolve the checks and merge it manually."
    fi
    if jq -e 'length > 0 and all(.[]; (.states | length > 0) and
        all(.states[]; IN("success", "neutral", "skipped")))' \
        <<< "$checks" >/dev/null; then
      return
    fi
    sleep 15
  done

  fail "Timed out waiting for required checks on $url at $head. Review the checks and merge it manually."
}

prepare_update
for ((generation = 1; ; generation++)); do
  open_pulls=$(gh api --method GET "$repo/pulls" --paginate --slurp \
    -f base=main -f state=open -f sort=created -f direction=desc |
    jq -c --arg branch "$branch_prefix" --arg repo "$GITHUB_REPOSITORY" '
      add | map(select(.user.login == "kirchdev-release[bot]" and
        ((.head.repo.full_name // "") | ascii_downcase) == ($repo | ascii_downcase) and
        (.head.ref == $branch or (.head.ref | startswith($branch + "-")))))')
  pull=''
  while IFS= read -r candidate; do
    if reuse_pull "$candidate"; then
      pull="$candidate"
      break
    fi
  done < <(jq -c '.[]' <<< "$open_pulls")
  if [[ -z "$pull" ]]; then
    open_pull
    read_head_diff
    [[ "$head_diff" == "$desired_diff" ]] || fail "Unexpected diff for the signed starter commit $head."
  else
    echo "Reusing starter pull request: $(jq -er .html_url <<< "$pull")"
  fi
  url=$(jq -er .html_url <<< "$pull")
  number=$(jq -er .number <<< "$pull")

  for obsolete in $(jq -r --argjson number "$number" '.[] | select(.number != $number) | .number' <<< "$open_pulls"); do
    gh api --method PATCH "$repo/pulls/$obsolete" -f state=closed --silent
  done

  wait_for_checks
  prepare_update
  if [[ "$desired_diff" != "$head_diff" ]] || ! git merge-base --is-ancestor "$parent" "$main"; then
    echo "main changed the starter update for $url. Rebuilding from $main."
    continue
  fi

  gh pr merge "$number" --repo "$GITHUB_REPOSITORY" --merge --match-head-commit "$head" ||
    fail "GitHub refused to merge $url at $head. Rerun this job if a starter manifest changed concurrently. Resolve any required approvals or rules before merging manually."
  finish
  exit 0
done
