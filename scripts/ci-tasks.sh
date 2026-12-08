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
  pnpm "$task" || failed+=("$task")
  echo '::endgroup::'
done

if [ "${#failed[@]}" -gt 0 ]; then
  echo "::error::${#failed[@]} check(s) failed: ${failed[*]}"
  exit 1
fi
