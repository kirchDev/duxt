---
title: Translate the docs once per release
description: Pull requests into dev change the English docs only, and one batch brings the translations up to date before the promotion to main.
status: accepted
date: 2026-12-29
---

## Context

The documentation is served in English, German, Spanish, French and Portuguese. Every pull request that changed an English page had to change its four translations as well, or the `CI / Test` check failed. Several pull requests between two releases rewrote the same translated pages, and conflicts multiplied with the languages.

The check compared file names. A translation of an older text passed, so pages drifted from their original without anyone noticing. Contributor pages and decision records were translated too, for readers who work on an English repository.

The layer already serves a page without a translation from its original and tells the reader so ([ADR-0007](/adr/0007-serve-translations-as-collections-of-their-own)).

## Decision

**A pull request into `dev` changes the English docs only.** Missing and outdated translations pass there.

**A pull request into `main` fails while a translation is missing or outdated**, and the check names the page and the language. There is no exception for an urgent release.

**Content decides what is outdated.** `apps/www/docs-translations.json` holds, for every translated file, the Git blob ID of the English original it was last translated from. A file without an entry counts as outdated. The check covers pages, partials and `.navigation.yml`.

**`11.contributing` and `99.adr` stay English in every language.** Only the section title in `.navigation.yml` is translated. A translated page there fails on every pull request, as does a translation whose original is gone.

A maintainer starts the batch by hand before a promotion. [Releases](/contributing/releases#translate-the-docs) describes the steps.

## Consequences

A page is translated once per release, from its final text. Gaps exist on `dev` only. The website reads `main` and the release tags, so its readers get complete translations.

A docs change that lands on `dev` after the batch needs a second, small one before the promotion.

An entry records that someone declared the translation current. It cannot prove that the translation is good. An English change that needs no new wording is recorded the same way, one file at a time.

ADR-0007 stays in force. The site relies on its fallback for contributor pages and decisions.

## Alternatives considered

**Compare commit dates.** A rebase or a change to formatting moves a date without changing the text, and a shallow CI checkout has no history to read.

**Store the hash in each translation's frontmatter.** Frontmatter reaches readers through the Markdown export, and the hash is no part of the page.
