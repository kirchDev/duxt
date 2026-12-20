import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  browserPath,
  hydrated,
  launchBrowser,
  missingBrowser,
  type Page
} from '../../../../apps/www/scripts/browser.ts';
import { stageConsumerSite } from '../consumer-site.ts';

const check = 'pages.md: rendered authored TOC';
const title = 'On this page';
const headings = [2, 3, 4, 5, 6].map((level) => ({
  level,
  text: `Fixture heading ${level}`,
  id: `fixture-heading-${level}`
}));
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 }
] as const;

async function observe(page: Page, url: string, mobile: boolean) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (!response?.ok() || response.url() !== url)
    throw new Error(
      `expected ${url}, observed ${response?.status()} ${response?.url()}`
    );
  await hydrated(page);

  const content = await page
    .locator('article :is(h2,h3,h4,h5,h6)')
    .evaluateAll((elements) =>
      elements.map(
        (heading) => `${heading.tagName.toLowerCase()}#${heading.id}`
      )
    );
  const authored = headings.map(({ level, id }) => `h${level}#${id}`);
  if (!isDeepStrictEqual(content, authored)) {
    throw new Error(
      `expected article headings [${authored}], observed [${content}]`
    );
  }

  if (mobile)
    await page.getByRole('button', { name: title, exact: true }).click();
  const scope = mobile ? page.getByRole('dialog', { name: title }) : page;
  const toc = scope.getByRole('navigation', { name: title, exact: true });
  await toc.waitFor({ state: 'visible' });
  return toc
    .getByRole('link')
    .evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute('href'))
    );
}

export async function verifyRenderedToc({
  defaultDepth,
  depths
}: {
  defaultDepth: number;
  depths: number[];
}) {
  const scenarios = [
    { name: 'default', depth: defaultDepth, frontmatter: '' },
    ...depths.map((depth) => ({
      name: `max-depth-${depth}`,
      depth,
      frontmatter: `toc: { maxDepth: ${depth} }\n`
    }))
  ];
  const executable = browserPath();
  if (!executable) throw new Error(missingBrowser(check));
  const fixture = stageConsumerSite(check);
  try {
    const { site, layer } = fixture;
    mkdirSync(join(site, 'docs'));
    for (const { name, frontmatter } of scenarios) {
      writeFileSync(
        join(site, 'docs', `${name}.md`),
        `---\ntitle: TOC fixture ${name}\n${frontmatter}---\n\n` +
          headings
            .map(
              ({ level, text }) =>
                `${'#'.repeat(level)} ${text}\n\nParagraph.\n`
            )
            .join('\n')
      );
    }
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `export default defineNuxtConfig({
        extends: [${JSON.stringify(layer)}],
        site: { url: 'https://toc.example' },
        ogImage: { enabled: false },
        appConfig: { duxt: { sources: [{ path: 'docs', history: false }] } }
      });\n`
    );
    const server = spawn(
      process.execPath,
      [
        join(site, 'node_modules/nuxt/bin/nuxt.mjs'),
        'dev',
        '--no-fork',
        '--host',
        '127.0.0.1',
        '--port',
        '0'
      ],
      {
        cwd: site,
        env: {
          ...process.env,
          NODE_ENV: 'development',
          NO_COLOR: '1',
          NUXT_TELEMETRY_DISABLED: '1'
        },
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );
    const ready = Promise.withResolvers<string>();
    const stopped = new Promise<void>((resolve) =>
      server.once('close', resolve)
    );
    const startup = setTimeout(
      () => ready.reject(new Error('Nuxt did not start within 90s')),
      90_000
    );
    let log = '';
    const onOutput = (text: string) => {
      log = (log + text).slice(-16_000);
      const origin = log.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (origin && /Nuxt Nitro server built/.test(log)) ready.resolve(origin);
    };
    for (const stream of [server.stdout, server.stderr])
      stream.setEncoding('utf8').on('data', onOutput);
    server.once('error', ready.reject);
    server.once('exit', (code, signal) =>
      ready.reject(new Error(`Nuxt exited with ${code ?? signal}`))
    );
    try {
      const origin = await ready.promise.catch((error: unknown) => {
        throw new Error(
          `${check}: no rendered evidence. ${String(error)}\n${log}`
        );
      });
      const browser = await launchBrowser(executable);
      try {
        const failures: string[] = [];
        for (const { name, width, height } of viewports) {
          const page = await browser.newPage({ viewport: { width, height } });
          page.setDefaultTimeout(10_000);
          page.setDefaultNavigationTimeout(60_000);
          for (const scenario of scenarios) {
            const label =
              scenario.name === 'default'
                ? 'default'
                : `maxDepth ${scenario.depth}`;
            const expected = headings
              .filter(({ level }) => level <= scenario.depth)
              .map(({ id }) => `#${id}`);
            let observed: (string | null)[];
            try {
              observed = await observe(
                page,
                `${origin}/${scenario.name}`,
                name === 'mobile'
              );
            } catch (error) {
              throw new Error(
                `${check}, ${label} (${name}): expected ${JSON.stringify(expected)}, rendered evidence unavailable. ${String(error)}`
              );
            }
            if (!isDeepStrictEqual(observed, expected)) {
              failures.push(
                `${label} (${name}): expected ${JSON.stringify(expected)}, observed ${JSON.stringify(observed)}`
              );
            }
          }
          await page.close();
        }
        if (failures.length)
          throw new Error(`${check}\n  ${failures.join('\n  ')}`);
      } finally {
        await browser.close();
      }
    } finally {
      clearTimeout(startup);
      server.kill('SIGTERM');
      await stopped;
    }
  } finally {
    fixture.remove();
  }
}
