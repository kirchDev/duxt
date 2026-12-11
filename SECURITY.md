# Security Policy

## Supported Versions

This project follows [Semantic Versioning](https://semver.org/). Security fixes are applied to the latest minor release of each currently-supported major branch.

While the packages are pre-1.0, only the **latest `0.x` release** of each receives security updates. There are no maintenance branches to back-port fixes to; upgrade to the current release to pick up a fix. Breaking changes may ship in minor versions per SemVer's `0.x` exception — please pin a tight version range.

|        Version         | Supported |
| :--------------------: | :-------: |
|     `0.x` (latest)     |    ✅     |
| `< 0.x` (older minors) |    ❌     |

Once `1.0.0` is released, this table will be updated to reflect the supported major lines.

## Reporting a Vulnerability

**Please do not file a public GitHub issue for security problems.**

Use one of the following private channels:

1. **GitHub Private Vulnerability Reporting** (preferred): open a private advisory at <https://github.com/kirchDev/duxt/security/advisories/new>.
2. **Email**: [titus.kirch@kirch.dev](mailto:titus.kirch@kirch.dev). PGP available on request.

Please include:

- A description of the vulnerability and its impact on sites built on the layer.
- Steps to reproduce.
- The affected package(s) and version(s).
- Any suggested fix, if you have one.

### What to expect

| Stage                        | Target timeline                                   |
| :--------------------------- | :------------------------------------------------ |
| Acknowledgement of report    | within **3 business days**                        |
| Initial assessment & triage  | within **7 business days**                        |
| Patch released (if accepted) | depends on severity — critical issues prioritised |
| Public disclosure & advisory | coordinated with reporter after the patch ships   |

If the report is **declined** (e.g. behaviour is intentional, out of scope, or a duplicate), you will receive a written explanation. You may publish your findings after we close the report.

### Scope

`duxt` is a **Nuxt layer published as `@kirchdev/duxt`**, with companion layers published as `@kirchdev/duxt-*` — they run inside a consumer's Nuxt application at build time and at runtime. A vulnerability here reaches every site built on them.

In scope — in the context of these layers, a "vulnerability" typically means:

- A path that leaks a private repository's content or a source token into the built output.
- Unescaped content rendered into a page, or a server route that serves more than the docs it should.
- An insecure default in a shipped workflow (e.g. overly broad `permissions`).
- A dependency in `package.json` that introduces a known CVE.

Out of scope:

- Vulnerabilities in upstream dependencies themselves (Nuxt, Nuxt Content and the other packages the layers build on) — report those to their respective maintainers.
- Misconfiguration in consuming sites.
- Issues that require an already-compromised host system or database.

## Credit

Reporters who follow this process responsibly are credited in the [CHANGELOG](CHANGELOG.md) and the corresponding GitHub Security Advisory, unless they prefer to remain anonymous.

---

Maintained by [Titus Kirch](https://github.com/TitusKirch/) / [IT-Dienstleistungen Titus Kirch](https://kirch.dev).
