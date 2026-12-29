# AGENTS.md

`duxt` is a Nuxt documentation layer on Nuxt Content v3, published as `@kirchdev/duxt` and consumed with `extends: ['@kirchdev/duxt']`, beside the companion layers in `packages/duxt-*`. `apps/www` serves the documentation and `apps/demo` serves the demo. Site checks read the builds of both apps. The layout is in [`docs/11.contributing/0.development.md`](docs/11.contributing/0.development.md).

**Path convention:** a path starting with `app/`, `build/`, `i18n/`, `modules/`, `server/` or `tests/`, and a bare `nuxt.config.ts`/`content.config.ts`, is relative to `packages/duxt`. Everything else is relative to the repo root.

## Commands

| Command | Note |
| :-- | :-- |
| `pnpm check:offline` | **The gate** for a change (`verify`): the retained checks the diff affects, without network, in five minutes. A change covered by a CI-only check needs CI read on the PR head. Run it through `verify-run.sh` with the flags in [`docs/11.contributing/4.offline-gate.md`](docs/11.contributing/4.offline-gate.md); exit 3 means an input is missing (`gate unavailable`), not red. |
| `pnpm check` | The full CI gate. A new check also goes into one `tasks:` line of `ci.yml`; `apps/www/tests/ci-tasks.test.ts` fails until it does. |
| `pnpm check:fix` | Fixes lint and format. `pnpm format` only checks. |
| `pnpm --filter www preview:cf` | The Workers build is not in `check`; run this when a change might break that side. |

The root `package.json` is the full list; every package task delegates to `turbo run <task> --filter=…`.

## Layer rules

- **Do not rebuild git-native sourcing.** Content's `CollectionSource` already takes `repository` (url, branch, tag, auth) and caches under `.data/content/`; `loadContentConfig` merges every layer's `content.config.ts` (later wins) as executed code. There is no collection-injection hook, and none is needed.
- **A public name is a breaking change to rename** — component, page, `app.config` key, hook, the `exports` map, `@kirchdev/duxt/integration`: `feat!:`.
- **Assume any path in the layer is read from the consumer's directory.** `css` and `componentDir` go through the `layer()` helper; the `@` alias is the consumer's, so the layer imports via `@duxt`. A layer's collections resolve against the layer, so the source `cwd` is computed absolutely at load time.
- **`nuxt` is a peerDependency of the layer** and a real dependency of `apps/www` and `apps/demo`. The optional peer `agents` that `/mcp` needs on Workers belongs in the apps, never in the layer. Provider layers peer-depend on `@kirchdev/duxt` with a wide range (`>=0.x.0 <1`), never `^0.x`.
- **Theme components are owned shadcn-vue in `app/components/ui/`, prefixed `Ui`** — unprefixed, they would auto-import over a consumer's `Button`. Add one with `pnpm dlx shadcn-vue@latest add <name>`; the hand-written fallback is in [code boundaries](docs/11.contributing/2.code-boundaries.md#theme).
- **Icons: the domain picks the set** (stack → `vscode-icons`, third party → `simple-icons`, region → `flag`, else `lucide`); never tint a monochrome mark. Rule: [`docs/10.about/1.icons.md`](docs/10.about/1.icons.md).
- **Markdown components are MDC, not MDX**, in `app/components/content/`.
- **No SQLite driver is installed** (`node:sqlite`); the fallback is `@libsql/client`, never `better-sqlite3`. Never set a deprecated `content.experimental` option — `tests/sqlite-connector.test.ts` fails on any.
- **The layer reads the deployed database only through `queryCollection()`.** No driver import under `server/` or `app/` (`tests/content-database.test.ts`); build-time readers read `content._localDatabase`, never `content.database`. Do not claim `pglite` works without a run.
- **Extensions are Nuxt layers.** The hooks are `duxt:search:records` at build time and `duxt:health:checks` at runtime. A new hook needs a consumer that cannot be written without it. Integration contributions are build-only `duxt.build.ts` files; parsers never go in `app.config.ts`.
- **Consent meets in `useDuxtConsent`**: service layers and consent tools never import each other, and the core asks and stores nothing.
- **MCP tools reach the request through `useEvent()`** — the handler's `extra` carries no H3 event. Keep `tests/mcp-tools.test.ts` building `extra` as a proxy that throws on any field the SDK does not define.
- **An assertion must be able to fail for the reason it names**, in every check and fixture.
- **Content's per-collection search stays the default**; a replacement must pass `searchIndexVerdict` in `apps/www/scripts/search-index-bench.ts`.

The reasons and the details are in [code boundaries](docs/11.contributing/2.code-boundaries.md).

## Tests

- **Components are not unit-tested; the build checks them.** A component the build never renders needs a fixture page (e.g. `apps/demo/content/docs/3.images.md`).
- **Never make `check:overflow` green with `truncate` or `overflow-hidden`** — it also asserts headings aren't clipped.
- **Never download a browser** for a check; `apps/www/scripts/browser.ts` uses an installed Chromium-family one.
- **A source added to the site needs its offline stand-in in the same change** (`apps/www/app/site-sources.ts` or `apps/demo/app/site-sources.ts`). `DUXT_OFFLINE=1` is set only by `scripts/check-offline.ts`; the published layer has no offline option.
- **Every task of `check` is in `OFFLINE_STEPS` or `OFFLINE_EXCLUSIONS`** in `scripts/offline-gate.ts`.

Commands, coverage and runtime limits: [`docs/11.contributing/3.checks.md`](docs/11.contributing/3.checks.md).

## Never

- **Never `--no-verify`** unless explicitly asked; Husky runs `lint-staged` and commitlint (Conventional Commits).
- **Never loosen `minimumReleaseAge` or the isolated linker** in `pnpm-workspace.yaml`, set `pmOnFail`, or move TypeScript to 7 — `vue-tsc` cannot run on it.
- **Never use enums or parameter properties** in meta scripts: they run on Node without a build step under `erasableSyntaxOnly`.
- **Never bundle heavy browser dependencies** (mermaid, CodeMirror, asciinema-player); `import()` them on demand.
- **Never paste a workflow body back in.** Workflows call [`kirchDev/workflows`](https://github.com/kirchDev/workflows). The seventh local body, `duxt-build.yml`, is duxt’s public reusable deployment workflow. The caller cancels inventory, shards and assembly together while an active publication finishes. CI requires PRs that change `duxt-build.yml` to also touch `packages/duxt/`. Put the workflow change and a related layer change in the same `feat:` or `fix:` commit, including when squashing into `dev`, so bumpthis credits the layer. The deployment action already lives under `packages/duxt/actions/deploy`. Pin external actions and workflows to a commit SHA with the version as a comment (`apps/www/tests/action-pins.test.ts`).
- **Never squash the promotion PR** — merge it with a merge commit, or the commits never reach the release.
- **Never translate `docs/` in a feature PR.** It changes the English files only; `docs/{de,es,fr,pt}` follow in one batch before the promotion, listed by `pnpm docs:translations`, and PRs into `main` fail until it is done. Moving or deleting an English page takes its translations along. `docs/11.contributing` and `docs/99.adr` are English only ([batch](docs/11.contributing/1.releases.md#translate-the-docs)).
- **Never rename `release.yml`** — it is the npm trusted publisher's file name.
- **Add or extend the release guide in `skills/upgrade-duxt/upgrades/`** in the PR that requires action on a consumer site. A companion whose row asks for more than a bump also needs a change file in `.changeset/` before the promotion ([rule](docs/11.contributing/1.releases.md#consumer-upgrade-instructions)).
- **Never allow a permission rule that runs arbitrary code**, and keep `turbo` out of `allow`. Change `.claude/settings.json` and `.codex/rules/default.rules` together; `pnpm check:policy` proves parity.
- **Never change a route's side in prose** — `DEPLOYMENT_ROUTES` in `apps/www/scripts/check-routes.ts` is authoritative.
- **Never patch core payload fields from the layer outside an opt-in split prerender.** That path may derive `buildId` from its inputs and pin `prerenderedAt`. The `apps/www` Workers build sets the same two fields for its own reproducible deploys. Change prerender concurrency (8) only on a verdict from `prerender-bench.yml`.

## Traps

- **A build from a checkout under a `.git` directory fails** as `defineMcpTool is not defined` (#87). Create worktrees outside the repo (`git worktree add ../duxt-<branch>`); `.claude/worktrees/…` is fine.
- **Stop `pnpm --filter www dev` before builds, checks or `typecheck:app`** — they share Content's cache and Nuxt artifacts. Never delete a live process's lock, `.data` or SQLite files.
- **The workspace hides what a consumer meets**: the root `tsconfig.json` maps `@duxt/*`, and `defineProps<T>()` resolves through tsconfig, not Vite's alias. `check:consumer` and `tests/sfc-prop-types.test.ts` cover it.
- **A layer dependency the site must reach belongs in `publicHoistPattern`**, or `nuxt typecheck` types Content queries as `never` and the Workers build loses `onig.wasm`.
- **oxfmt breaks MDC**: `docs/**/*.md`, `README.md`, `AGENTS.md` and changelogs stay out of it, and `lint-staged.config.ts` repeats that list.
- **A `feat:` or `fix:` confined to root `docs/` or `apps/www` releases nothing** — bumpthis credits a component only with commits touching its `path`.
- **Workers-only rules are guarded by `NITRO_PRESET.startsWith('cloudflare')`** in `apps/www/nuxt.config.ts`; the origin is pinned twice (`i18n.baseUrl` and `runtimeConfig.public.i18n.baseUrl`). Hostname, route and D1 belong to the OpenTofu estate; CI's deploy token has no D1 rights.
- **`packages/duxt` must not be `"private": true`**; the root is.

## Where it is decided

- Contributor steps, branching and releases — [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Repository, checks, offline gate, workflows, agent setup, the website — [`docs/11.contributing/`](docs/11.contributing/)
- Architecture decisions — [`docs/99.adr/`](docs/99.adr/)
- The skills use their defaults. Use `update-tituskirch-skills` to add project preferences.
