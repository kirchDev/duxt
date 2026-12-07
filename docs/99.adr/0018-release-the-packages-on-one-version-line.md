---
title: Release the packages on one version line
description: The layer and its companion layers share one linked version line and one release pull request; only changed packages release.
status: accepted
date: 2026-12-07
navigation: false
---

Partly supersedes
[ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo): the
monorepo, its layout and the component tags stand; the packages share one
version line, cut by release-me instead of release-please.

## Context

ADR-0011 made every package its own release unit and rejected a shared version,
because it would republish unchanged packages under a new number. The companion
layers are built and tested against the layer in the same gate, and each carried
a number that said nothing about the layer it was released with.

## Decision

We release `@kirchdev/duxt` and its companion layers as one linked family with
release-me. A release takes the family's highest version plus the bump, and only
the packages that changed are released. All of them go through one shared
release pull request. Each package keeps its own `<name>@vX.Y.Z` tag.

## Consequences

Packages released together carry the same number, so a version says which of
them belong to one release. An unchanged package is not republished, which was
the objection to a shared version. A package therefore skips numbers, and a gap
in its releases means nothing.

A companion can release without the layer, so the newest version of the family
is not always a version of the layer. Anything that looks for the latest release
has to read the tags of the whole family.

The npm trusted publisher of each package names the release workflow's file, so
renaming that file stops publishing until npm is changed too.

## Alternatives considered

**Independent versions**, as ADR-0011 had them. Each number is exact for its
package, and nothing in it says which layer release it came with.

**One fixed version for all packages.** The simplest to read, but it republishes
packages nobody changed.
