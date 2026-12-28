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
import { describe, expect, it } from 'vitest';

const layer = fileURLToPath(new URL('..', import.meta.url));

interface Site {
  /** The languages of the one source, the original first. */
  source: string[];
  /** `duxt.locales`. */
  served: string[];
  /** The body of the site's `i18n.config.ts`, on a site that configures i18n. */
  i18nConfig?: string;
}

/** Prepare a site with the config module alone and return what it printed. */
function prepare({ source, served, i18nConfig }: Site): string {
  const root = mkdtempSync(join(tmpdir(), 'duxt-stranded-'));
  try {
    symlinkSync(join(layer, 'node_modules'), join(root, 'node_modules'), 'dir');
    writeFileSync(
      join(root, 'nuxt.config.ts'),
      `export default defineNuxtConfig(${JSON.stringify({
        modules: [join(layer, 'modules/config.ts')],
        experimental: { chromeDevtoolsProjectSettings: false },
        ...(i18nConfig === undefined
          ? {}
          : { i18n: { defaultLocale: served[0], locales: served } })
      })})`
    );
    mkdirSync(join(root, 'app'));
    writeFileSync(
      join(root, 'app/app.config.ts'),
      `export default defineAppConfig(${JSON.stringify({
        duxt: { sources: [{ path: 'docs', locales: source }], locales: served }
      })})`
    );
    if (i18nConfig !== undefined) {
      mkdirSync(join(root, 'i18n'));
      writeFileSync(
        join(root, 'i18n/i18n.config.ts'),
        `export default defineI18nConfig(() => { ${i18nConfig} });`
      );
    }

    const prepared = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
      import { loadNuxt, buildNuxt } from 'nuxt/kit';
      const nuxt = await loadNuxt({ cwd: process.cwd(), overrides: { _prepare: true } });
      try { await buildNuxt(nuxt); } finally { await nuxt.close(); }
      console.log('runtime', JSON.stringify(nuxt.options.runtimeConfig.duxt));
    `
      ],
      { cwd: root, encoding: 'utf8', timeout: 15_000 }
    );
    const output = prepared.stdout + prepared.stderr;
    expect(prepared.status, output).toBe(0);
    return output;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const warning = (output: string) =>
  output.split('\n').find((line) => line.includes('never read'));

describe('the warning about translations nobody can read', () => {
  it('names the unread language and not the one another code reads', () => {
    const line = warning(
      prepare({
        source: ['en-GB', 'fr', 'zh-Hant'],
        served: ['en-GB', 'zh-TW']
      })
    );

    expect(line).toMatch(/\bfr\b/);
    expect(line).not.toContain('zh-Hant');
  }, 20_000);

  it('counts a fallback on a site without Chinese, for the warning alone', () => {
    const output = prepare({
      source: ['en-GB', 'fr'],
      served: ['en-GB', 'ja-JP'],
      i18nConfig: `return { fallbackLocale: { 'ja-JP': ['fr'] } };`
    });

    expect(warning(output)).toBeUndefined();
    expect(output).toContain('runtime {}');
  }, 20_000);

  it('says so where the fallback cannot be read, and builds on', () => {
    const line = warning(
      prepare({
        source: ['en-GB', 'fr'],
        served: ['en-GB', 'ja-JP'],
        i18nConfig: `useNuxtApp(); return { fallbackLocale: { 'ja-JP': ['fr'] } };`
      })
    );

    expect(line).toMatch(/\bfr\b/);
    expect(line).toContain('fallbackLocale was not considered');
  }, 20_000);

  it('runs no i18n config where every translation is read', () => {
    const output = prepare({
      source: ['en-GB', 'de'],
      served: ['en-GB', 'de-DE'],
      i18nConfig: `console.log('config was run'); return {};`
    });

    expect(warning(output)).toBeUndefined();
    expect(output).not.toContain('config was run');
  }, 20_000);
});
