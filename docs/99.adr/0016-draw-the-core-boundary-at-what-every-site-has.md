---
title: Draw the core boundary at what every site has
description: A feature leaves the core for its own dependencies or a format only some sites read, never for its size.
status: accepted
date: 2026-12-02
navigation: false
---

# ADR-0016 — Draw the core boundary at what every site has

## Context

Several section types and providers had left `@kirchdev/duxt` for packages of their own, and each extraction was argued from scratch. The changelog raised the question again (#158). It is sizeable, but it brings no dependency of its own, and it leans on parts of the core every versioned site uses: git contributors, component tags, the version switcher, the lifecycle banner and the feed. Without a stated rule, every new section type would reopen the same argument, and size alone kept suggesting extractions that would cost more seams than they saved.

## Decision

We will keep a feature in the core when it lives on what every documentation site has: Markdown, git and versions. A feature leaves the core when it brings dependencies the core would not otherwise carry, or when it reads a third-party format or service that only some sites use. Line count is not a criterion.

A feature leaves through the seams that already exist, the build contributions, `sectionTypes` and the search hook. We will not open a new public seam only so that something can be extracted.

A dependency loaded on demand and used directly by Markdown content, as Mermaid is, does not count against the core.

When this was decided, the rule kept the changelog, the RSS route, versions, search, `llms.txt` and MCP in the core. The RSS route serves whichever section the feed names, not only a changelog. MCP brings a toolkit of its own, and the rule reads that dependency by what it serves: every site's own pages, to any agent, which is a capability every site has rather than a format only some read. It sent the OpenAPI, Bruno and Terraform/OpenTofu adapters out (#129), where the search providers and the wiki had already gone.

## Consequences

The question has one answer that a reviewer can check against a feature's dependencies and inputs, instead of its size. The core carries code that a site without, say, a changelog never uses; the contribution seam only keeps that code from generating pages there. A feature the rule would move but that no existing seam can carry stays in the core until a seam earns its place on its own, so an extraction can wait on unrelated design work.

## Alternatives considered

**Extract the changelog into its own package.** It would shrink the core, but needs new seams in versioning, git metadata and the feed, for a package with no dependencies of its own.

**Extract only the RSS route**, the one piece always registered. It lost because the feed serves any named section, not the changelog alone.
