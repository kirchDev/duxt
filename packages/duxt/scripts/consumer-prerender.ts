import assert from 'node:assert/strict';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join, relative } from 'node:path';
import { writeManifest } from '../../../scripts/ci-manifest.ts';
import { stageConsumerSite } from './consumer-site.ts';

// The wrappers Nuxt's payload plugin writes, and the one built-in collection.
// Each is a type name followed by references.
const PAYLOAD_TYPES = new Set([
  'EmptyRef',
  'EmptyShallowRef',
  'Island',
  'NuxtError',
  'Reactive',
  'Ref',
  'Set',
  'ShallowReactive',
  'ShallowRef'
]);
const UNDEFINED = -1;

/** The text Nuxt writes for these entries, in a payload file and in a page. */
const encodePayload = (entries: unknown[]) =>
  JSON.stringify(entries)
    .replaceAll('<', '\\u003C')
    .replaceAll('/', '\\u002F')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');

/**
 * A Nuxt payload without the two differences that have no effect:
 *
 * 1. The key order of the `data` and `_errors` records. It follows which
 *    request finishes first, and Nuxt reads both by key.
 * 2. Object keys whose value is `undefined`. Nuxt Content sets `page: undefined`
 *    on navigation items, and the prerender cache shared between pages stores
 *    JSON, which drops the key.
 *
 * Both move the references between the entries, so the entries are numbered
 * again in the order of the walk. Anything else stays as it is, and a payload
 * this cannot read fails.
 */
export function comparablePayload(text: string) {
  const source = JSON.parse(text) as unknown;
  assert(Array.isArray(source) && source.length, 'The payload has no entries');
  assert(encodePayload(source) === text, 'The payload has another encoding');

  const records = new Set<unknown>();
  const { data, _errors } = source[0] as Record<string, unknown>;
  for (let record of [data, _errors]) {
    while (Array.isArray(source[record as number]))
      record = source[record as number][1];
    records.add(record);
  }

  const entries: unknown[] = [];
  const indexes = new Map<number, number>();
  const visit = (reference: unknown): number => {
    assert(
      Number.isInteger(reference) &&
        (reference as number) >= -6 &&
        (reference as number) < source.length,
      `The payload has an unknown reference ${JSON.stringify(reference)}`
    );
    const from = reference as number;
    // A negative reference is a constant such as `undefined` or `NaN`.
    if (from < 0) return from;
    const known = indexes.get(from);
    if (known !== undefined) return known;
    const to = entries.push(null) - 1;
    indexes.set(from, to);
    const value = source[from] as unknown;
    if (Array.isArray(value)) {
      const [type, ...references] = value;
      if (typeof type === 'string') {
        assert(PAYLOAD_TYPES.has(type), `The payload has an unknown ${type}`);
        entries[to] = [type, ...references.map(visit)];
      } else entries[to] = value.map(visit);
    } else if (value && typeof value === 'object') {
      const properties = Object.entries(value).filter(
        ([, property]) => property !== UNDEFINED
      );
      if (records.has(from))
        properties.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      entries[to] = Object.fromEntries(
        properties.map(([key, property]) => [key, visit(property)])
      );
    } else entries[to] = value;
    return to;
  };
  visit(0);
  assert.equal(entries.length, source.length, 'The payload has unused entries');
  return encodePayload(entries);
}

/** The file with its payload made comparable; every other byte is kept. */
function comparableFile(path: string, bytes: Buffer) {
  try {
    if (path.endsWith('_payload.json'))
      return Buffer.from(comparablePayload(bytes.toString()));
    if (!path.endsWith('.html')) return bytes;
    const page = bytes.toString();
    // A static file such as a DevTools preview has no payload.
    if (!page.includes('__NUXT_DATA__')) return bytes;
    let payloads = 0;
    const html = page.replace(
      /(<script\b[^>]*\bid="__NUXT_DATA__"[^>]*>)(.*?)(?=<\/script>)/gs,
      (_, tag: string, payload: string) => {
        payloads++;
        return tag + comparablePayload(payload);
      }
    );
    assert.equal(payloads, 1, `The page has ${payloads} payloads`);
    return Buffer.from(html);
  } catch (cause) {
    throw new Error(`${path} cannot be compared`, { cause });
  }
}

function snapshot(output: string) {
  const publicDir = join(output, 'public');
  const paths = readdirSync(publicDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => relative(publicDir, join(parentPath, name)))
    .sort();
  const files = new Map<string, Buffer>();
  for (const path of paths) {
    if (path.startsWith('_nuxt/builds/')) continue;
    const bytes = readFileSync(join(publicDir, path));
    if (path.endsWith('.html')) {
      for (const [, url] of bytes
        .toString()
        .matchAll(/(?:href=|src=|"#entry":)"(\/_nuxt\/[^"?]+)"/g)) {
        assert(
          existsSync(join(publicDir, url!)),
          `${path} references missing client asset ${url}`
        );
      }
    }
    files.set(path, comparableFile(path, bytes));
  }
  for (const landing of ['pt-PT', 'pt-BR', 'vue-landing', 'v1'])
    assert(
      files.has(`${landing}/index.html`),
      `the comparison covers the landing page /${landing}`
    );
  return files;
}

export function checkConsumerPrerender(part?: string) {
  assert(
    !part ||
      ['ordinary', 'undeclared', 'single', 'double', 'seeded'].includes(part),
    'Unknown consumer part'
  );
  const consumer = stageConsumerSite('check:consumer prerender');
  const { site, layer } = consumer;
  const checkLanding = !part || part === 'ordinary';
  try {
    mkdirSync(join(site, 'docs'));
    writeFileSync(
      join(site, 'docs/index.md'),
      '---\ntitle: Home\n---\n\n[Guide](/guide)\n'
    );
    writeFileSync(
      join(site, 'docs/guide.md'),
      '---\ntitle: Guide\n---\n\nThe guide content.\n\n[Crawl-only entry](/catalog/linked.json)\n\n[Retired entry](/catalog/retired.json)\n'
    );
    for (const [folder, title] of [
      ['docs/de-DE', 'Anleitung'],
      ['docs/pt-PT', 'Guia'],
      ['docs/pt-BR', 'Guia'],
      ['legacy', 'Legacy guide'],
      ['legacy/de-DE', 'Ältere Anleitung']
    ]) {
      mkdirSync(join(site, folder), { recursive: true });
      writeFileSync(
        join(site, folder, 'guide.md'),
        `---\ntitle: ${title}\n---\n`
      );
    }
    for (const [folder, intro] of [
      ['docs', 'Introduction to duxt.'],
      ['docs/de-DE', 'Einführung in duxt.']
    ]) {
      mkdirSync(join(site, folder, '_partials'), { recursive: true });
      writeFileSync(
        join(site, folder, '_partials/intro.md'),
        `---\ntitle: Introduction\n---\n\n${intro}\n`
      );
    }
    mkdirSync(join(site, 'app/pages'), { recursive: true });
    copyFileSync(
      new URL('../../../apps/demo/fixtures/landing/index.mdc', import.meta.url),
      join(site, 'docs/pt-PT/index.md')
    );
    copyFileSync(
      new URL('../../../apps/demo/fixtures/landing/index.vue', import.meta.url),
      join(site, 'app/pages/vue-landing.vue')
    );
    writeFileSync(
      join(site, 'docs/pt-BR/index.draft.md'),
      '---\ntitle: Draft landing\nlayout: landing\n---\n\n# Draft landing\n'
    );
    writeFileSync(
      join(site, 'legacy/index.md'),
      '---\ntitle: Prefixed landing\nlayout: landing\n---\n\n# Prefixed landing\n'
    );
    writeFileSync(
      join(site, 'docs/_partials/index.md'),
      '---\ntitle: Partial landing\nlayout: landing\n---\n\n# Partial landing\n'
    );
    // The ordinary landing build deletes this broken page again.
    if (checkLanding)
      writeFileSync(
        join(site, 'docs/de-DE/index.md'),
        `---
title: Broken landing
layout: landing
---

::landing-showcase
---
index: 0
showcase:
  title: Broken demo
  demo:
    type: component
    name: UnregisteredLandingDemo
---
::
`
      );
    writeFileSync(
      join(site, 'app/pages/shared-intro.vue'),
      `<script setup lang="ts">
import Partial from '../../node_modules/${layer}/app/components/content/Partial.vue';
definePageMeta({ layout: false });
</script>
<template><Partial name="intro" /></template>\n`
    );
    writeFileSync(
      join(site, 'app/app.config.ts'),
      `const locales = ['en-GB', 'de-DE', 'pt-PT', 'pt-BR'];
const origin = { repo: 'example/fixture' };
export default defineAppConfig({ duxt: { locales, landing: { headline: 'Configured landing' }, sources: [
  { path: 'docs', version: 'main', origin, locales, history: false },
  { path: 'legacy', version: 'v1', origin, locales: ['en-GB', 'de-DE'], history: false }
] } });\n`
    );
    writeFileSync(
      join(site, 'pin-prerendered-at.server.ts'),
      "export default defineNuxtPlugin(app => { if (import.meta.prerender) app.hook('app:rendered', () => { app.payload.prerenderedAt = 1; }); });\n"
    );
    for (const prefix of ['', 'de-DE']) {
      const catalog = join(site, 'server/routes', prefix, 'catalog');
      mkdirSync(catalog, { recursive: true });
      writeFileSync(
        join(catalog, '[id].prerender.ts'),
        "export default defineEventHandler((event) => { if (getRouterParam(event, 'id') === 'retired.json') throw createError({ statusCode: 404 }); return { value: 'Prerender-only entry' }; });\n"
      );
    }
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `import { copyFileSync, cpSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { useNuxt } from 'nuxt/kit';

process.env.DUXT_DEPLOY_SITEMAP_TIMESTAMP = '2026-09-02T00:00:00.000Z';
const snapshot = process.env.FIXTURE_CLIENT_SNAPSHOT;
const buildId = snapshot && JSON.parse(readFileSync(join(snapshot, 'plan.json'), 'utf8')).buildId;
export default defineNuxtConfig({
  extends: [${JSON.stringify(layer)}],
  compatibilityDate: '2026-09-02',
  i18n: { baseUrl: 'https://example.test' },
  site: { url: 'https://example.test' },
  ogImage: { enabled: false },
  sitemap: { credits: false },
  ...(buildId ? { buildId, runtimeConfig: { app: { buildId } }, plugins: ['./pin-prerendered-at.server.ts'] } : {}),
  nitro: { prerender: { concurrency: 1, crawlLinks: true, failOnError: false, routes: ['/', '/guide', '/sitemap.xml', '/v1/guide', '/de-DE/v1/guide', '/pt-PT/v1/guide', '/pt-BR/v1/guide', '/shared-intro', '/de-DE/shared-intro', '/de-DE', '/pt-BR', '/pt-PT', '/vue-landing'] } },
  hooks: {
    'modules:done'() {
      // Use local copies of the branch and tag without downloading a remote.
      for (const source of useNuxt().options.appConfig.duxt.resolvedSources)
        source.refKind = source.version === 'v1' ? 'tag' : 'branch';
    },
    'prerender:routes': ({ routes }) => routes.add('/catalog/entry'),
    'nitro:build:before'() {
      if (!snapshot) return;
      const { options: { buildDir }, buildOutputs } = useNuxt();
      const client = join(buildDir, 'dist/client');
      rmSync(client, { recursive: true });
      cpSync(join(snapshot, 'client'), client, { recursive: true });
      for (const name of ['client.manifest.mjs', 'client.precomputed.mjs'])
        copyFileSync(join(snapshot, name), join(buildDir, 'dist/server', name));
      buildOutputs.entryChunkName = () => readFileSync(join(snapshot, 'client.entry.mjs'), 'utf8');
    }
  },
  ...(process.env.NITRO_PRESET?.startsWith('cloudflare') ? { content: { database: { type: 'd1', bindingName: 'DB' } } } : {})
});\n`
    );

    const cli = (root: string, ...args: string[]) =>
      consumer.run(
        process.execPath,
        [
          join(root, 'node_modules', layer, 'bin/duxt.mjs'),
          'prerender',
          ...args
        ],
        root,
        {
          NUXT_TELEMETRY_DISABLED: '1',
          // Of two shards the first renders on a thread. A published layer
          // starts it from `node_modules`, where Node strips no types.
          DUXT_PRERENDER_WORKERS: args.includes('1/2') ? '2' : ''
        }
      );
    const output = join(site, '.output');
    const config = join(site, 'nuxt.config.ts');
    if (checkLanding) {
      const ordinary = consumer.nuxt(['build'], {
        NUXT_TELEMETRY_DISABLED: '1'
      });
      assert.equal(ordinary.status, 0, ordinary.output);
      const readLanding = (path: string) =>
        readFileSync(join(output, 'public', path, 'index.html'), 'utf8');
      assert.ok(
        /<h1[^>]*>Configured landing<\/h1>/.test(readLanding('')),
        'An ordinary root index, a prefixed index and a partial leave the configured landing in place'
      );
      assert.match(
        ordinary.output,
        /landing\.showcase component "UnregisteredLandingDemo" was not registered/
      );
      assert.ok(
        !existsSync(join(output, 'public/de-DE/index.html')),
        'An eligible Markdown landing with a broken component fails instead of rendering the configured default'
      );
      rmSync(join(site, 'docs/de-DE/index.md'));
      for (const [path, mode] of [
        ['pt-PT', 'authored Markdown'],
        ['pt-BR', 'locale fallback with a production draft excluded'],
        ['vue-landing', 'Vue composition']
      ]) {
        const html = readLanding(path!);
        const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';
        assert.ok(main.includes('data-duxt-landing="contained"'), mode);
        assert.ok(
          /<h1[^>]*>Harbour Docs<\/h1>[\s\S]*?<h2[^>]*>On board<\/h2>[\s\S]*?<h2[^>]*>Ready to sail<\/h2>/.test(
            main
          ),
          `${mode} renders the same ordered headings`
        );
        for (const text of [
          'Arrivals',
          'Read the guide',
          'public guides',
          'Offline handbook'
        ])
          assert.ok(main.includes(text), `${mode} renders "${text}"`);
        assert.ok(
          !main.includes('<article'),
          `${mode} uses the landing layout`
        );
        assert.ok(/<title>Harbour Docs/.test(html), `${mode} sets the title`);
        assert.ok(
          /property="og:type" content="website"/.test(html),
          `${mode} sets the website type`
        );
      }
      for (const [page, file] of [
        ['v1/guide', 'guide.md'],
        ['de-DE/v1/guide', 'de-DE/guide.md']
      ]) {
        const html = readFileSync(
          join(output, 'public', page, 'index.html'),
          'utf8'
        );
        assert(
          html.includes(
            `https://github.com/example/fixture/edit/main/docs/${file}`
          ),
          `the edit link on /${page} points to its own language on main`
        );
      }
      for (const [page, intro] of [
        ['shared-intro', 'Introduction to duxt.'],
        ['de-DE/shared-intro', 'Einführung in duxt.']
      ]) {
        const html = readFileSync(
          join(output, 'public', page, 'index.html'),
          'utf8'
        );
        assert(
          html.includes(intro),
          `/${page} renders the partial in its own language`
        );
      }
      assert.match(ordinary.output, /\/catalog\/retired\.json \(404\b/);
      assert(!existsSync(join(output, 'public/catalog/retired.json')));
      assert(
        existsSync(join(output, 'public/catalog/linked.json')),
        ordinary.output
      );
      assert.deepEqual(
        JSON.parse(
          readFileSync(join(output, 'public/catalog/linked.json'), 'utf8')
        ),
        { value: 'Prerender-only entry' },
        'an ordinary Nuxt build crawls the linked route without a seed'
      );
      rmSync(output, { recursive: true });
      if (part) return;
    }
    if (!part || part === 'undeclared') {
      const undeclared = join(site, '.data', 'undeclared');
      mkdirSync(undeclared, { recursive: true });
      const undeclaredPlan = join(undeclared, 'plan');
      const undeclaredPart = join(undeclared, 'part');
      cli(site, 'inventory', '--plan', undeclaredPlan, '--parts', '1');
      assert.throws(
        () =>
          cli(
            site,
            'render',
            '--plan',
            undeclaredPlan,
            '--shard',
            '1/1',
            '--output',
            undeclaredPart
          ),
        /routes outside the inventory: .*\/catalog\/linked\.json/
      );
      assert(
        !existsSync(undeclaredPart),
        'an incomplete part cannot be assembled'
      );
      if (part) return;
    }
    writeFileSync(
      config,
      readFileSync(config, 'utf8').replace(
        "'/guide', '/sitemap.xml'",
        "'/guide', '/sitemap.xml', '/catalog/linked.json', '/de-DE/catalog/linked.json'"
      )
    );
    const files = [
      'index.html',
      '_payload.json',
      'guide/index.html',
      'guide/_payload.json',
      'de-DE/guide/index.html',
      'de-DE/guide/_payload.json',
      'catalog/entry'
    ];
    let baseline: Buffer[] | undefined;
    let ordinarySite: ReturnType<typeof snapshot> | undefined;
    for (const count of part ? [part === 'double' ? 2 : 1] : [1, 2]) {
      const artifacts = join(site, '.data', String(count));
      const plan = join(artifacts, 'plan');
      const shards = join(artifacts, 'shards');
      mkdirSync(shards, { recursive: true });
      cli(site, 'inventory', '--plan', plan, '--parts', String(count));
      if (!ordinarySite && (!part || part === 'seeded')) {
        const seeded = consumer.nuxt(['build'], {
          NUXT_TELEMETRY_DISABLED: '1',
          FIXTURE_CLIENT_SNAPSHOT: plan
        });
        assert.equal(seeded.status, 0, seeded.output);
        ordinarySite = snapshot(output);
        // pt-PT is declared first but sorts last, so the pair reveals route order.
        const sitemap = ordinarySite.get('__sitemap__/de-DE.xml')!.toString();
        const guide = sitemap
          .split('<url>')
          .find((entry) =>
            entry.includes('<loc>https://example.test/de-DE/guide</loc>')
          );
        for (const locale of ['pt-PT', 'pt-BR'])
          assert(
            guide?.includes(`hreflang="${locale}"`),
            `the sitemap entry of /de-DE/guide lists the ${locale} alternate`
          );
        if (part === 'seeded') return writeManifest(ordinarySite);
        rmSync(output, { recursive: true });
      }
      for (let index = 1; index <= count; index++) {
        const job = join(site, '../job');
        cpSync(site, job, {
          recursive: true,
          verbatimSymlinks: true,
          filter: (path) =>
            !['.data', '.nuxt', '.output', 'node_modules/.cache'].some(
              (dir) => {
                const name = relative(site, path);
                return name === dir || name.startsWith(`${dir}/`);
              }
            )
        });
        try {
          cli(
            job,
            'render',
            '--plan',
            plan,
            '--shard',
            `${index}/${count}`,
            '--output',
            join(shards, String(index))
          );
        } finally {
          rmSync(job, { recursive: true });
        }
        if (count === 2 && index === 1) {
          assert.throws(
            () =>
              cli(
                site,
                'assemble',
                '--plan',
                plan,
                '--shards',
                shards,
                '--output',
                output
              ),
            /Expected 2 shard directories/
          );
          assert(
            !existsSync(output),
            'a missing shard cannot leave a publishable directory'
          );
        }
      }
      cli(
        site,
        'assemble',
        '--plan',
        plan,
        '--shards',
        shards,
        '--output',
        output
      );

      assert(
        existsSync(join(output, 'server/index.mjs')),
        'the assembled site has its server bundle'
      );
      assert(
        existsSync(join(output, 'public/sitemap_index.xml')),
        'the assembled site has its sitemap index'
      );
      const assembled = snapshot(output);
      const pages = files.map((file) => assembled.get(file)!);
      assert.match(pages[2]!.toString(), /The guide content\./);
      assert.deepEqual(JSON.parse(pages[6]!.toString()), {
        value: 'Prerender-only entry'
      });
      const links = [
        ...pages[2]!.toString().matchAll(/(?:href|src)="(\/_nuxt\/[^"?]+)"/g)
      ];
      assert(links.length, 'the assembled page imports client assets');
      for (const [, url] of links)
        assert(
          existsSync(join(output, 'public', url!)),
          `the assembled site serves ${url}`
        );
      const payload = JSON.parse(pages[3]!.toString()) as [
        { prerenderedAt: number },
        ...unknown[]
      ];
      assert.equal(payload[payload[0].prerenderedAt], 1);
      if (part) return writeManifest(assembled);
      assert(ordinarySite);
      assert.deepEqual(
        [...assembled.keys()],
        [...ordinarySite.keys()],
        'ordinary and split builds write the same public routes'
      );
      for (const [file, bytes] of ordinarySite) {
        const actual = assembled.get(file)!;
        if (actual.equals(bytes)) continue;
        const offset = bytes.findIndex((byte, index) => byte !== actual[index]);
        const start = Math.max(0, offset - 30);
        const end = start + 140;
        assert.fail(
          `Split output differs from ordinary Nuxt at ${file} (byte ${offset}):\n` +
            `Split: ${actual.subarray(start, end).toString()}\n` +
            `Ordinary: ${bytes.subarray(start, end).toString()}`
        );
      }
      if (baseline)
        assert.deepEqual(
          pages,
          baseline,
          'one and two shards emit identical pages and payloads'
        );
      else baseline = pages;
      rmSync(output, { recursive: true });
      rmSync(artifacts, { recursive: true });
    }
  } finally {
    consumer.remove();
  }
  console.log(
    'check:consumer: one and two prerender shards produce identical fixture pages and payloads.'
  );
}
