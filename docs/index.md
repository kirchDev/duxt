---
title: Documentation
description: A Nuxt layer that turns a repository's docs folder into a versioned, multi-repo documentation site.
icon: lucide:book-open-text
navigation: false
---

Everything duxt does, in four parts. Start on the left if you are new, or pick
the part you came for.

## Get started

::page-cards{path="/getting-started"}
::

## Concepts

The getting-started pages take you from nothing to a running site. These explain
what the pieces are, where the seams sit, and why each is built the way it is.

::page-cards{path="/concepts"}
::

## Guides

Each page here completes one task and ends with a checklist. The model behind
them is in [Concepts](/concepts/layers); every key they set is in the
[Reference](/reference/configuration).

::page-cards{path="/guides"}
::

## Reference

What a consumer can write, call or override. **A name documented here is part of
the public surface**: renaming it is a breaking change of the layer, which is
what makes these pages worth depending on.

::page-cards{path="/reference"}
::

### Composables

Auto-imported, like every composable in a Nuxt layer — no import line.

Each page names the signature, what comes back, and the one thing about it that
is not obvious from the return type.

#### Config and content

Start here in a replaced component: these five answer "what does this site say"
and "what is this page part of".

#### Paths and versions

A documentation path and a URL are not the same string: the URL carries the
locale, the repository and the version. These four are the seam between them.

#### Reading experience

Everything that makes the site behave like a place someone is reading rather than
a set of documents.

### Components — Page

Provenance, the copy control, the feedback block and the card around a code
block.

### Endpoints

All of it is generated from the same collections the pages render from, so none
of it can drift from what is published.

Everything a model reads, and why there are two llms files, is in
[Machine readers](/concepts/machine-readers).

## Add-ons

An add-on is a Nuxt layer published next to duxt rather than inside it. A site
that wants one adds it to `extends` beside `@kirchdev/duxt`; a site that does
not carries none of its code. Each page here installs one. What they build on is
in [Hooks](/reference/hooks).

::page-cards{path="/add-ons"}
::

Two things are deliberately not here. Contributing to duxt itself lives in
[`CONTRIBUTING.md`](https://github.com/kirchDev/duxt/blob/main/CONTRIBUTING.md),
and the decisions behind the layer are recorded in
[Architecture decisions](/adr/decision-log).

What the layer is built on, and what it was built after, is in
[Credits](/credits).
