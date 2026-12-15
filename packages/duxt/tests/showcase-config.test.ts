import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const layer = fileURLToPath(new URL('..', import.meta.url));

it.each([
  ['app.config.ts', 'MissingDemo', '"MissingDemo"'],
  ['app.config.ts', undefined, '<missing>'],
  ['nuxt.config.ts', '', '""'],
  ['nuxt.config.ts', 42, '42']
] as const)(
  'rejects %s showcase component name %j during Nuxt preparation',
  (input, name, display) => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-showcase-'));
    try {
      symlinkSync(
        join(layer, 'node_modules'),
        join(root, 'node_modules'),
        'dir'
      );
      mkdirSync(join(root, 'app/components'), { recursive: true });
      writeFileSync(
        join(root, 'app/components/FixtureShowcaseDemo.vue'),
        '<template><p>Fixture demo</p></template>'
      );
      const config = {
        duxt: {
          landing: {
            showcase: [
              {
                title: 'Known demo',
                demo: { type: 'component', name: 'FixtureShowcaseDemo' }
              },
              { title: 'Invalid demo', demo: { type: 'component', name } }
            ]
          }
        }
      };
      if (input === 'app.config.ts')
        writeFileSync(
          join(root, 'app/app.config.ts'),
          `export default defineAppConfig(${JSON.stringify(config)})`
        );
      writeFileSync(
        join(root, 'nuxt.config.ts'),
        `export default defineNuxtConfig(${JSON.stringify({
          modules: [join(layer, 'modules/config.ts')],
          experimental: { chromeDevtoolsProjectSettings: false },
          ...(input === 'nuxt.config.ts' ? { appConfig: config } : {})
        })})`
      );

      const prepared = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
      import { loadNuxt, buildNuxt } from 'nuxt/kit';
      const nuxt = await loadNuxt({ cwd: process.cwd(), overrides: { _prepare: true } });
      try { await buildNuxt(nuxt); } finally { await nuxt.close(); }
    `
        ],
        {
          cwd: root,
          encoding: 'utf8',
          timeout: 15_000
        }
      );
      const output = prepared.stdout + prepared.stderr;
      expect(prepared.status, output).toBe(1);
      expect(output).toContain(
        `duxt: landing.showcase band 2 has invalid component name ${display}`
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
  20_000
);
