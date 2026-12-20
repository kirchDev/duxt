# Dev draft CI reuse study

**Insufficient live evidence.** The observation window closed with zero draft-to-ready transitions on `dev`. Reuse correctness and savings remain inconclusive.

## Observation window

The study covers ordinary draft-to-ready events on `kirchDev/duxt` pull requests targeting `dev` in the first 30 minutes after #554 merged. The UTC window starts at 02:14:38 on December 20, 2026 and ends just before 02:44:38. The cutoff was set before collecting transitions. Ready-at-open PRs, synchronization runs, other target branches and activity before the merge are outside the cohort. The threshold for a substantive evaluation is two distinct PRs and at least one transition eligible for reuse, including an eligible miss. [Study brief](https://github.com/kirchDev/duxt/issues/556) · [Prerequisite PR](https://github.com/kirchDev/duxt/pull/554)

The landed `dev` workflow defaults to reuse unless `DUXT_REUSE_DRAFT_CI` is `false`. The repository variable list contained no override. Organization variables were unavailable to the read credential. The post-merge #515 Plan used the landed workflow file, and `CI / Supersede draft` succeeded. Its job condition requires reuse to be enabled. That synchronization run verifies the effective setting for its event and is excluded from the readiness cohort. [Landed workflow](https://github.com/kirchDev/duxt/blob/d3a2eac5307a010eb9f270d82c960ea89024e837/.github/workflows/ci.yml) · [Settings evidence](https://github.com/kirchDev/duxt/actions/runs/50569449833/job/156037798693)

PR timeline `ready_for_review` events define the cohort. CI attempt evidence determines the outcome. A reuse verdict needs a successful original draft, the same repository, PR, target, head, event base, merge revision and Plan fingerprint, plus a successful current Gate linking that draft. The fingerprint binds the tested tree, workflow revision and selected checks. Fresh verification needs successful jobs for the current selected plan. Both paths need a successful current registry audit and Gate. CodeQL and Adapters are checked separately. [Draft lookup](https://github.com/kirchDev/duxt/blob/d3a2eac5307a010eb9f270d82c960ea89024e837/scripts/ci-draft.ts) · [CI workflow](https://github.com/kirchDev/duxt/blob/d3a2eac5307a010eb9f270d82c960ea89024e837/.github/workflows/ci.yml)

Runner minutes sum executed job durations, including setup-only jobs. Attempt elapsed time runs from the first executed CI job start to the last executed CI job completion. A site build is an executed `Build the site` step. A full applicable CI execution runs the selected verification, including the registry audit and Gate. Runs, attempts, full executions and site builds are counted separately. The five-minute dev PR budget applies to attempt elapsed time. [Offline gate and hosted CI budget](https://github.com/kirchDev/duxt/blob/d3a2eac5307a010eb9f270d82c960ea89024e837/docs/11.contributing/4.offline-gate.md)

## Live outcomes

The closing scan paginated open and closed PR records updated since the merge, read their timelines, and cross-checked pull-request runs of `CI` in the same window. The timeline detector also found each of the three known readiness events in the historical baseline.

| Cohort count                                                                                                                                        |           Observed |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | -----------------: |
| Ordinary `dev` transitions                                                                                                                          |                  0 |
| Distinct PRs with a transition                                                                                                                      |                  0 |
| Eligible, ineligible, or unknown eligibility                                                                                                        | 0 in each category |
| Completed reuse, eligible misses, in-flight waits, fresh fallbacks, superseded attempts, incorrect outcomes, or insufficient proof for a transition | 0 in each category |

There were zero verified avoided executions. The sample leaves reuse correctness, runner-minute savings, site builds avoided and readiness latency inconclusive. The historical numbers below describe fresh verification, and the earlier simulation is reported separately.

At 02:44:42 UTC the closing scan had examined five updated PR timelines and six in-window CI runs. The CI runs were excluded for the following reasons.

| Reason                                  | CI runs                                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` target                           | [#540 synchronization](https://github.com/kirchDev/duxt/actions/runs/50569257251)                                                                                                                                                                                                                                   |
| Ready at open                           | [#559 initial run](https://github.com/kirchDev/duxt/actions/runs/50570426679)                                                                                                                                                                                                                                       |
| Head updates on already-ready `dev` PRs | [#515 first update](https://github.com/kirchDev/duxt/actions/runs/50569449833), [#515 second update](https://github.com/kirchDev/duxt/actions/runs/50570332469), [#551 update](https://github.com/kirchDev/duxt/actions/runs/50570746508), [#559 update](https://github.com/kirchDev/duxt/actions/runs/50571860841) |

## Historical fresh-verification baseline

The #554 baseline predates landing. Each pair kept its head, event base and tested merge revision between the two attempts. All three plans selected `typecheck:app`, `test` and `check:deploy-determinism`, which are outside the reuse allowlist. Each pair performed two full applicable CI executions in two runs and two attempts. #543 performed zero site builds despite running fresh both times. [Historical measurements and modeled comparison](https://github.com/kirchDev/duxt/pull/554)

| PR and CI attempts                                                                                                                                                 | CI elapsed draft / ready | CI runner minutes draft / ready / pair | Site builds draft / ready | Tested merge revision |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -----------------------: | -------------------------------------: | ------------------------: | --------------------- |
| [#541 draft](https://github.com/kirchDev/duxt/actions/runs/50546402318/attempts/1) / [ready](https://github.com/kirchDev/duxt/actions/runs/50551988202/attempts/1) |              4:31 / 4:57 |                     34.8 / 35.1 / 69.9 |                     2 / 2 | `df971378`            |
| [#543 draft](https://github.com/kirchDev/duxt/actions/runs/50548802895/attempts/1) / [ready](https://github.com/kirchDev/duxt/actions/runs/50554179936/attempts/1) |              2:56 / 2:53 |                     13.3 / 13.6 / 26.9 |                     0 / 0 | `ae4a1897`            |
| [#546 draft](https://github.com/kirchDev/duxt/actions/runs/50551577762/attempts/1) / [ready](https://github.com/kirchDev/duxt/actions/runs/50554087640/attempts/1) |              4:59 / 5:04 |                    57.6 / 54.8 / 112.3 |                     2 / 2 | `377ebaca`            |

#546's readiness attempt exceeded the five-minute budget by four seconds. The pair totals use unrounded job durations. In each pair, the independent Adapters runs succeeded on both events. Draft CodeQL was skipped and readiness CodeQL succeeded.

| PR   |                                                                                                                Adapters runner minutes, pair |                                   CodeQL readiness elapsed / runner minutes |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------: |
| #541 | 11.0 [draft](https://github.com/kirchDev/duxt/actions/runs/50546402349) / [ready](https://github.com/kirchDev/duxt/actions/runs/50551988083) | 1:23 / 2.0 [run](https://github.com/kirchDev/duxt/actions/runs/50551988420) |
| #543 | 11.8 [draft](https://github.com/kirchDev/duxt/actions/runs/50548802921) / [ready](https://github.com/kirchDev/duxt/actions/runs/50554179966) | 1:48 / 2.2 [run](https://github.com/kirchDev/duxt/actions/runs/50554180366) |
| #546 | 10.5 [draft](https://github.com/kirchDev/duxt/actions/runs/50551577975) / [ready](https://github.com/kirchDev/duxt/actions/runs/50554087684) | 1:37 / 2.0 [run](https://github.com/kirchDev/duxt/actions/runs/50554087908) |

The #554 simulation estimated 52 seconds and 2.57 runner minutes with unconditional verification versus 43 seconds and 2.00 runner minutes with reuse for a matching completed draft and a repository-only plan. The simulation excluded queueing and setup-only matrix jobs. [Simulation assumptions](https://github.com/kirchDev/duxt/pull/554)
