#!/usr/bin/env bash
set -euo pipefail

# Only run in a fresh CI checkout, before a build or after Nuxt exits.
# Never mix parsed rows from the download archive with a keyed database.
[[ ${GITHUB_ACTIONS:-} == true && -d ${RUNNER_TEMP:-} && -n ${GITHUB_OUTPUT:-} ]] || exit 1
shopt -s nullglob
rows=(apps/www/.data/content/contents.sqlite*)
if (( ${#rows[@]} )); then
  mv -- "${rows[@]}" "$(mktemp -d "$RUNNER_TEMP/duxt-rows.XXXXXX")/"
fi

if [[ ${1:-} == --isolate-only ]]; then exit 0; fi

# Content checks source bytes and Markdown options. Include the local
# parser code too, so edits to a transform still exercise that code.
fingerprint=$(git ls-files --stage -- pnpm-lock.yaml pnpm-workspace.yaml patches \
  packages apps/www/package.json apps/www/nuxt.config.ts apps/www/duxt.build.ts \
  apps/www/app apps/www/modules apps/www/fixtures apps/www/site-layers apps/demo apps/fixtures | git hash-object --stdin)
echo "fingerprint=$fingerprint" >> "$GITHUB_OUTPUT"
