import { execFile } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const layer = fileURLToPath(new URL('..', import.meta.url));

/**
 * `nuxt-link-checker` looks at the links once Nitro has closed the prerenderer,
 * and asks it for every address that was not rendered. A check that gets no
 * answer there reports links that work and misses redirects, so this compares
 * a whole `nuxt generate` with the real module.
 */
const SITE: Record<string, string> = {
  'package.json': '{ "private": true, "type": "module" }',
  'nuxt.config.ts': `export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  modules: ['nuxt-link-checker', ${JSON.stringify(join(layer, 'modules/parallel-prerender.ts'))}],
  site: { url: 'https://links.example' },
  linkChecker: { failOnError: true, report: { json: true } },
  nitro: {
    prerender: { crawlLinks: true, failOnError: false, ignore: ['/server'] }
  }
});`,
  'app/pages/index.vue': `<template>
  <main>
    <a href="/other">a page</a>
    <a href="/other#there">an anchor</a>
    <a href="/other#nowhere">no such anchor</a>
    <a href="/missing">no such page</a>
    <a href="/server/up">answered by the server alone</a>
    <a href="/server/missing">no such address on the server</a>
    <a href="/moved">a redirect</a>
  </main>
</template>`,
  'app/pages/other.vue':
    '<template><h1 id="there"><a href="/">back</a></h1></template>',
  'server/routes/server/up.ts': `export default defineEventHandler(() => 'up');`,
  'server/routes/moved.ts': `export default defineEventHandler((event) =>
  sendRedirect(event, '/other', 301));`,
  'server/middleware/thread.ts': `import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';
export default defineEventHandler(() =>
  appendFileSync('threads', threadId + '\\n'));`
};

async function generate(workers?: string) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-prerender-links-'));
  try {
    symlinkSync(join(layer, 'node_modules'), join(root, 'node_modules'), 'dir');
    for (const [file, content] of Object.entries(SITE)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), content);
    }
    const { code, output } = await new Promise<{
      code: unknown;
      output: string;
    }>((resolve) =>
      execFile(
        process.execPath,
        ['node_modules/nuxt/bin/nuxt.mjs', 'generate'],
        {
          cwd: root,
          env: {
            ...process.env,
            NODE_ENV: 'production',
            // Vitest sets it, and the build logs nothing where it is set.
            TEST: undefined,
            NO_COLOR: '1',
            NUXT_TELEMETRY_DISABLED: '1',
            DUXT_PRERENDER_WORKERS: workers
          },
          timeout: 110_000
        },
        (error, stdout, stderr) =>
          resolve({ code: error?.code ?? 0, output: stdout + stderr })
      )
    );
    const read = (file: string) => {
      try {
        return readFileSync(join(root, file), 'utf8');
      } catch {
        throw new Error(`The build wrote no ${file}:\n${output}`);
      }
    };
    return {
      code,
      errors: output.split('\n').filter((line) => line.includes('ERROR')),
      report: read('.output/link-checker-report.json'),
      threads: new Set(read('threads').trim().split('\n'))
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

it('leaves the link check its findings', async () => {
  const [{ threads, ...one }, { threads: several, ...pool }] =
    await Promise.all([generate(), generate('2')]);

  expect(pool).toEqual(one);
  // The threads are warm, and the bundle is never loaded on the main one.
  expect(threads).toEqual(new Set(['0']));
  expect(several.size).toBe(2);
  expect(several).not.toContain('0');

  // What both of them found: three broken links, and a redirect.
  expect(one.code).toBe(1);
  expect(one.errors).toEqual([
    expect.stringContaining('found 3 errors, failing build')
  ]);
  const [page, ...others] = JSON.parse(one.report) as {
    route: string;
    reports: {
      link: string;
      error: { name: string }[];
      warning: { name: string }[];
    }[];
  }[];
  expect(others).toEqual([]);
  expect(
    page!.reports.map(({ link, error, warning }) => [
      link,
      ...[...error, ...warning].map(({ name }) => name)
    ])
  ).toEqual([
    ['/other#nowhere', 'missing-hash'],
    ['/missing', 'no-error-response'],
    ['/server/missing', 'no-error-response'],
    ['/moved', 'redirects']
  ]);
}, 120_000);
