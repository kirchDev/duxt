# Content pack measurement

The run behind [ADR-0013](../../../docs/99.adr/0013-load-content-bundles-at-runtime.md), measured in November 2026.

Both processes ran from `apps/www` on the same machine with eight CPUs and the
same source and installed dependencies. Fixed public Git mirrors supplied the
remote inputs over isolated loopback HTTPS, with external networking disabled.
Both started without a Content parse database or previous templates and parsed
all 9,603 files. Runner setup and copying inputs were outside the timed
processes. Both exited with code `0`.

| Measurement            | Content-only pack | Full `nuxt build` |
| :--------------------- | ----------------: | ----------------: |
| Wall time              |          110.36 s |          278.54 s |
| Fraction of full build |            39.62% |              100% |
| Collection dumps       |                95 |                95 |

All 95 compressed collection dumps and the literal `checksums` and
`checksumsStructure` exports were byte-identical. The complete
`database.compressed.mjs`, `manifest.ts` and `sql_dump.txt` also matched, with
96 table entries in both manifests.

| File                      |      Bytes | SHA-256 (both runs)                                                |
| :------------------------ | ---------: | :----------------------------------------------------------------- |
| `database.compressed.mjs` | 18,747,182 | `e708db643cc47bc0cd742e910124f5cdd63586e9d06fd4c6301a35d871a2bb1f` |
| `manifest.ts`             |    104,380 | `43bd5c30c30e426a117053d9256684aa992c52a9b72493c4af2b95ee1ea8df65` |
| `sql_dump.txt`            | 76,747,454 | `eba31689710dc03ce165dfeb9770c666c7f561083336a7fc1ba85828c334fb00` |

The content-only sequence was:

```js
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { loadNuxt, buildNuxt } from 'nuxt/kit';

const buildDir = await mkdtemp(join(process.cwd(), '.nuxt-pack-'));
const nuxt = await loadNuxt({
  cwd: process.cwd(),
  dev: false,
  overrides: { buildDir }
});
try {
  nuxt.options._prepare = true;
  await buildNuxt(nuxt);
  // Save buildDir/content before disposing the temporary directory.
} finally {
  await nuxt.close();
}
```

Production module initialization and parsing finished **before** `_prepare` was
enabled. Setting it earlier would skip parsing; reusing the build directory
would permit stale template output. This generated templates without bundling
Vite or Nitro. The comparison ran `node node_modules/nuxt/bin/nuxt.mjs build` from
`apps/www`, without configuration overrides. The spike added no production
packer or runtime loader.
