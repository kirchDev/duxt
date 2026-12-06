---
title: Group alternative sources as editions
description: Mark existing sources as the same documentation in another language or stack, one group per site.
status: accepted
date: 2026-12-03
navigation: false
---

# ADR-0015 — Group alternative sources as editions

## Context

A framework documented in several languages (PHP, Go, Rust) needs one site where each language is its own tree, with its own versions and navigation, and where a reader can move to the matching page in another language. duxt serves several repositories and versions, but nothing says that two sources are the same documentation for a different stack. A switcher, counterpart pages and edition-scoped search all need that fact. "Language" already means the locale in duxt, and `flavor` is taken on a source.

## Decision

We group existing sources as editions under one top-level `editions` key. An edition references a source by the `slug` it already claims, and it adds no new kind of source and no new hook. A site has one group. Every edition is served under its own prefix, the first one included, so no edition reads as the primary one. The first entry is the main edition, and a URL without an edition prefix redirects (301) to the same path there. The build rejects an edition naming no source, a source listed twice and an edition source without a `slug`, and it records each collection's edition on the resolved manifest.

## Consequences

Label, order and the main edition live in one list rather than spread over source entries. A site without editions builds and serves exactly as before. Adding editions to an existing site moves its main tree under a prefix; the redirect keeps old links working, at the cost of one route rule per page. A second axis, such as language × platform, is out of reach until a consumer needs one, because it would be a cross product of collections.
