# Contributing to duxt

Thanks for contributing! 🛠️ This guide covers how work is done in this repository.

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

## Reporting issues

- **Questions, ideas, possible bugs**: the [Discord forum](https://discord.duxt.app/).
- **Confirmed bugs**: a [Bug report](https://github.com/kirchDev/duxt/issues/new?template=bug_report.yml), with a minimal reproduction.
- **Feature requests**: a [Feature request](https://github.com/kirchDev/duxt/issues/new?template=feature_request.yml).
- **Security vulnerabilities**: never a public issue — see [SECURITY.md](SECURITY.md).

## Development setup

Node **26** (`.nvmrc`; the published packages support 24.15+), **pnpm 12**, `git`.

```bash
git clone https://github.com/kirchDev/duxt.git
cd duxt
pnpm install   # wires husky hooks
```

Run the site with `pnpm --filter www dev`, and stop it before `pnpm build:app`, `pnpm check` or `pnpm typecheck:app`: they share Content's cache and Nuxt's build artifacts, and a conflicting command exits naming the owning PID. After a crash, retry once that process has exited. Never delete a live process's lock, `.data`, SQLite or WAL files — a lock's age is no proof its owner stopped.

Run everything from the root. The [development guide](https://duxt.app/contributing/development) covers the repository layout and checks.

## Checks

| Command                        | When                                                                                     |
| :----------------------------- | :--------------------------------------------------------------------------------------- |
| `pnpm check:offline`           | Before you push: the checks your change affects, without network, in about five minutes. |
| `pnpm check`                   | The full CI gate; the chain is the `check` script in `package.json`.                     |
| `pnpm check:fix`               | Auto-fixes lint and format.                                                              |
| `pnpm --filter www preview:cf` | When a change might break the Workers build, which `check` leaves out.                   |

Keep them green before you push. What each check covers is in [Tests and checks](https://duxt.app/contributing/checks).

## Branching & PRs

1. Branch off `dev`; PRs target `dev`, which is rolled up into `main` for releases.
2. [Conventional Commits](https://www.conventionalcommits.org/), enforced by commitlint (`feat!:` or `BREAKING CHANGE:` for breaking changes).
3. One concern per PR, docs updated with it, in English only. Translations follow [once per release](docs/11.contributing/1.releases.md#translate-the-docs).

## Style & quality gates

Husky runs `lint-staged` (oxlint + oxfmt) and commitlint on commit. If a hook fails, fix it and commit again — never `--no-verify`.

## Releases

bumpthis on `main` turns `feat:` and `fix:` commits into one shared release PR for the packages they touch; merging it tags the releases, and npm publishes each tagged version it lacks. You need not bump versions or edit the changelog — details are in [Releases](https://duxt.app/contributing/releases).

## Agent instructions

Agent rules live in [AGENTS.md](AGENTS.md).

## License

Contributions are licensed under the [MIT License](LICENSE).
