#!/usr/bin/env bash
# Runs the `pnpm` tasks one CI job was given: each in its own log group, all of
# them even when one fails, so a red job names every check that failed.
set -uo pipefail

if [ "$#" -eq 0 ]; then
  echo '::error::This job was given no tasks.'
  exit 1
fi

failed=()
for task in "$@"; do
  echo "::group::$task"
  case "$task/${DUXT_CI_PART:-}" in
    build:app/www|build:app/demo) pnpm exec turbo run build --filter="$DUXT_CI_PART" ;;
    test/workspace) pnpm exec turbo run test --filter='!@kirchdev/duxt' ;;
    test/layer) pnpm --filter @kirchdev/duxt exec vitest run --exclude tests/content-pack.test.ts ;;
    test/pack) pnpm --filter @kirchdev/duxt exec vitest run tests/content-pack.test.ts ;;
    test/?*) echo "::error::Unknown test group $DUXT_CI_PART"; exit 1 ;;
    *) pnpm "$task" ;;
  esac || failed+=("$task")
  echo '::endgroup::'
done

if [ "${#failed[@]}" -gt 0 ]; then
  echo "::error::${#failed[@]} check(s) failed: ${failed[*]}"
  exit 1
fi
