---
title: Publish the changelog once
description: A changelog is built once from the default version and served unversioned; the per-version copies redirect.
status: accepted
date: 2026-12-04
navigation: false
---

# ADR-0017 — Publish the changelog once

## Context

Since September 2026 a changelog section was published per documentation version: each version read its own `CHANGELOG.md` and served it inside that version, so `/v2.x/releases` sat beside `/v2.x/guides`, and every version had to ship the file. The aim was that a reader who changes versions stays in the changelog. In practice the release list carried a version picker of its own, which asks "which version of the releases" on the page that is the list of versions (#220).

## Decision

We will build a changelog section once, from the default version's `CHANGELOG.md`, and serve it at a URL with no version in it. The `changelog` type is `global` again. The URLs the per-version copies had answer with a 301: a release page to the same release, anything the changelog has no page for to its overview, in the reader's language. No configuration key brings the copies back.

## Consequences

A changelog is append-only, so the default version's file already holds every release an older copy did; nothing a reader could open before is lost. The version picker goes from the changelog through the rule that already hides it where there is one version. A non-default version no longer needs a `CHANGELOG.md`. A reader on an older version who opens the changelog leaves that version's URL space, and the switcher no longer keeps them in the changelog when they change versions. Removing the per-version pages is a breaking change for sites that linked them, softened by the redirects.

## Alternatives considered

**Hide the picker on changelog sections only.** It keeps every per-version copy and its build requirement, and adds a special case for one section type to the sidebar and the mobile sheet.

**A per-section option to switch the picker off.** New public configuration for a problem only the changelog has, which could then never be removed.
