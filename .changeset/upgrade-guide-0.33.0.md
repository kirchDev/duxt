---
'duxt': patch
---

**Before you upgrade to 0.33.0**, check the [upgrade guide](https://github.com/kirchDev/duxt/blob/main/skills/upgrade-duxt/upgrades/0.33.0.md) if a workflow in your repository runs `duxt-cache-key`, itself or through `duxt-build.yml`, or if your code imports `@kirchdev/duxt/sources-cache`. Only the folders of public sources listed in `app.config.ts` are cached now, and nothing reads the cache entries of earlier versions any more.
