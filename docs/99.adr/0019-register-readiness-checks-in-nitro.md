---
title: Register readiness checks in Nitro
description: Nuxt layers contribute request-time dependency checks through a typed Nitro hook.
status: accepted
date: 2026-12-13
---

## Context

Meilisearch and Typesense are optional layers that own the configuration and permission to contact their search services. Core cannot infer which service a site uses or whether the operator has authorized a probe. A build-time contribution has no access to the request or the deadline for readiness.

## Decision

Nitro calls `duxt:health:checks` once per readiness request. The Meilisearch and Typesense layers register callbacks when their operators enable health checks. The build-extension fixture registers its own callback through the same hook and exercises the result in `check:extensions`.

Core runs the callbacks, holds the deadline, aggregates the statuses and formats the response. Each callback receives the H3 event and a cancellation signal. Reasons are recorded in the server log.

## Consequences

An operator can monitor a search service from the same readiness endpoint as Content. A search service failure contributes `warn`, while a Content failure contributes `fail`. Liveness remains independent of the hook.
