---
title: Load content bundles at runtime
description: Narrow the rebuild-only default for opt-in Node and SQLite deployments, after measuring a content-only pack against a full build.
status: accepted
date: 2026-11-04
navigation: false
---

Partly supersedes
[ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime):
rebuilding stays the default; a Node server on SQLite may opt into loading
content bundles at runtime.

## Context

A wiki can change its Markdown more often than its application code. Rebuilding
an image for every edit ties content to the release pipeline; a pod without
egress cannot fetch the source itself.
[ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime)
chose immutable deployments, a useful default for static sites and Workers.

The exception needed evidence that content could be packed without compiling the
application. On 2026-11-04, the spike used `apps/www` at
`725534546886f06220f62a99525070ee63978a50`, Node 26.11.1, Nuxt 4.6.2 and
Content 3.16.2: 96 collections, 9,603 files and 95 public collection dumps.

| Measurement | Content-only pack | Full `nuxt build` |
| :---------- | ----------------: | ----------------: |
| Wall time | 110.36 s | 278.54 s |
| Fraction of full build | 39.62% | 100% |
| Collection dumps | 95 | 95 |

See [the measurement](https://github.com/kirchDev/duxt/blob/dev/apps/www/scripts/content-pack-spike.md).

## Decision

Allow content bundles as an explicit opt-in for Node deployments using SQLite.
This narrows ADR-0006 for that deployment only; rebuilds remain the default and
the path for Workers and static output. The spike passed both agreed gates:
byte-identical dumps and checksums, and pack wall time at most half the build's.

A bundle may change content, redirects and documentation media. Schema changes,
new sources or versions, and new MDC component code still require an image.
Compatibility and hashes are validated before importing every collection in one
SQLite transaction and publishing matching Content checksums. Rejection leaves
the active content in place.

Transport is an operator-owned directory with an atomically replaced `current`
pointer; the layer needs no storage client, credentials or egress. The packer
comes from the application's commit, with a tested second Docker target and an
expected compatibility hash checked before publication. Existing MDC components
are global in bundle mode; content may use a subset of that set. Replicas switch
independently, accepting skew up to the poll interval plus import time.

## Consequences

Content and application releases become independent within this scope, at the
cost of compatibility validation and atomic activation. Content's dump format,
dump route and mutable checksum export need contract tests. The cold pack still
spent most of its time parsing; this measurement establishes the speedup for
this tree, not every consumer or cache state. Replica skew and a browser keeping
its current content until a full reload are accepted costs.

## Alternatives considered

**Rebuild an image for every content push.** Remains the default; the measured
content-only stage justified an exception for the motivating wiki.

**Replace ADR-0006 everywhere.** Rejected: static sites and Workers retain their
immutable build model.

**Let Content restore lazily, or fetch storage from the layer.** Per-collection
restore cannot switch every collection atomically. A storage client would bring
credentials and egress into the application instead of leaving transport with
the operator.
