import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join, relative } from 'node:path';
import { stageConsumerSite } from './consumer-site.ts';

export function checkConsumerPrerender() {
  const consumer = stageConsumerSite('check:consumer prerender');
  const { site, layer } = consumer;
  try {
    mkdirSync(join(site, 'docs'));
    writeFileSync(
      join(site, 'docs/index.md'),
      '---\ntitle: Home\n---\n\n[Guide](/guide)\n'
    );
    writeFileSync(
      join(site, 'docs/guide.md'),
      '---\ntitle: Guide\n---\n\nThe guide content.\n'
    );
    mkdirSync(join(site, 'app'));
    writeFileSync(
      join(site, 'app/app.config.ts'),
      "export default defineAppConfig({ duxt: { locales: ['en-GB', 'de-DE'], sources: [{ path: 'docs', history: false }] } });\n"
    );
    mkdirSync(join(site, 'server/routes/catalog'), { recursive: true });
    writeFileSync(
      join(site, 'server/routes/catalog/[id].prerender.ts'),
      "export default defineEventHandler(() => ({ value: 'Prerender-only entry' }));\n"
    );
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `export default defineNuxtConfig({
  extends: [${JSON.stringify(layer)}],
  compatibilityDate: '2026-09-02',
  i18n: { baseUrl: 'https://example.test' },
  site: { url: 'https://example.test' },
  ogImage: { enabled: false },
  nitro: { prerender: { crawlLinks: true, routes: ['/', '/sitemap.xml'] } },
  hooks: { 'prerender:routes': ({ routes }) => routes.add('/catalog/entry') },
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
          NUXT_TELEMETRY_DISABLED: '1'
        }
      );
    const output = join(site, '.output');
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
    for (const count of [1, 2]) {
      const artifacts = join(site, '.data', String(count));
      const plan = join(artifacts, 'plan');
      const shards = join(artifacts, 'shards');
      mkdirSync(shards, { recursive: true });
      cli(site, 'inventory', '--plan', plan, '--parts', String(count));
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
      const pages = files.map((file) =>
        readFileSync(join(output, 'public', file))
      );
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
