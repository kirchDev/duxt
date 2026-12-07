# Search index measurement

The numbers behind [ADR-0010](../../../docs/99.adr/0010-keep-contents-per-collection-search-as-the-default.md), measured in September 2026 with `search-index-bench.ts`.

**Payload — Pagefind wins, decisively.** An English reader's first query costs
**1,448 KB** today (1,108 KB of WASM SQLite and its worker, 340 KB of dumps
across the seven collections in scope) and every query after it is free. The
same query against one Pagefind index costs **150 KB**, and every query after it
**13 KB**. Even discounting the database engine entirely — Content loads it on
demand, and a client-side `queryCollection` on a route change can summon it too
— 340 KB against 150 KB, and the 340 KB is the half that grows with every source
a consumer adds while the 150 KB is not.

**Ranking — Pagefind wins, per language.** One index over every source returned
a single ranked list, and the filters came straight off the record contract with
no adaptation: `source` held `/`, `/demo`, `/demo/api`, `/demo/changelog`,
`/demo/changelog-flat`, `/demo/collection`, `/releases`, `/tf`, and `version`
held `main`, `v0.1.0`, `v0.2.0`, `v0.2.6`, `v0.3.4`, `v1.x`, `v2.x`, `v3.x`.
`interleave()` would retire — for the sources. It would not retire outright:
Pagefind indexes each language separately and selects one at runtime, its
documentation describes no way to search two together, and `mergeIndex` against
the same base path is skipped, so the language fallback an untranslated page
depends on still needs a second instance and two incomparable score spaces.

**Typo tolerance — Pagefind loses, and takes the fallback with it.** Pagefind
stems per language and has no fuzzy matching. `collecton` was salvaged by prefix
into 360 results; `verison` — a transposition — returned **three unrelated
pages**. That is worse than the FTS5 behaviour it replaces, because it is not an
empty result: `useDuxtSearch()` falls back to Fuse precisely when the exact pass
returns nothing, so three wrong answers are three reasons the fallback never
fires. Fuse would have to stay, and the trigger that summons it would have to be
rewritten around a provider that answers confidently and wrongly.

**Output — one file per indexed section.** The index emitted **12,066 files**
and 6.80 MiB for 11,937 records, one fragment per section, against the 1,414 a
Cloudflare build of `www/` writes today. Cloudflare Workers caps a version at
20,000 static files on the free plan. A documentation site whose index grows by
one file per section per source per version per locale reaches that from a
site with ninety pages of source material, and a consumer who adds a language
would discover it in a failed deploy.

**The packaging is not an obstacle.** `pagefind@1.5.2` is MIT, ships seven
prebuilt binaries as `optionalDependencies` covering every platform `engines`
promises, and needs neither a postinstall download nor a node-gyp toolchain —
the bar `better-sqlite3` failed. Indexing 11,937 records took 6.8 seconds and
the whole index was in memory after 10.0. Nothing about it conflicts with
[ADR-0006](/adr/0006-rebuild-on-a-schedule-rather-than-refresh-at-runtime):
everything happens during the build.
