import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { hydrated } from '../../../apps/www/scripts/browser.ts';
import type { ConsumerSite } from './consumer-site.ts';

/** A `duxt.theme` that sets every key, as a site writes it. */
export const CONSUMER_THEME = `{
  base: 'slate',
  accent: { light: '#4f46e5', dark: 'oklch(68% 40% -83deg)' },
  radius: 'lg',
  font: { body: 'inter' },
  code: 'github-default'
}`;

/**
 * A highlight theme for one mode, as a site writes it in `nuxt.config.ts`. It
 * is not one of the presets, and the other mode keeps the one in
 * `CONSUMER_THEME`.
 */
export const CONSUMER_HIGHLIGHT =
  "content: { build: { markdown: { highlight: { theme: { dark: 'nord' } } } } }";

/** The string colour of `nord`. */
const NORD_STRING = 'rgb(163, 190, 140)';

/** The stylesheet the site adds, for `css` in its `nuxt.config.ts`. */
export const CONSUMER_CSS = '~/assets/css/main.css';

/** What `CONSUMER_THEME` and the site's own stylesheet draw together. */
const EXPECTED = {
  light: {
    background: 'oklch(1 0 0)',
    foreground: 'oklch(0.129 0.042 264.695)',
    accent: 'oklch(0.968 0.007 247.896)',
    primary: 'rgb(79, 70, 229)',
    'primary-foreground': 'oklch(1 0 0)',
    'duxt-cm-string': 'rgb(10, 48, 105)'
  },
  dark: {
    background: 'oklch(0.129 0.042 264.695)',
    foreground: 'oklch(0.984 0.003 247.858)',
    accent: 'oklch(0.279 0.041 260.031)',
    primary: 'oklch(0.68 0.16 277)',
    'primary-foreground': 'oklch(0 0 0)',
    'duxt-cm-string': 'rgb(165, 214, 255)'
  }
} as const;

/** The site's own tokens, set once and outside any cascade layer. */
const OWN = {
  ring: 'rgb(1, 2, 3)',
  'duxt-cm-comment': 'rgb(4, 5, 6)'
};

export function writeConsumerTheme(site: string) {
  mkdirSync(join(site, 'app/assets/css'), { recursive: true });
  writeFileSync(
    join(site, 'app/assets/css/main.css'),
    `:root { ${Object.entries(OWN)
      .map(([name, value]) => `--${name}: ${value};`)
      .join(' ')} }\n`
  );
  // The command block is coloured by the highlighter the browser also runs,
  // the fence by the one Content runs.
  writeFileSync(
    join(site, 'docs/theme.md'),
    `---
title: Theme
---

A paragraph.

\`\`\`bash
pnpm dlx fixture 'north'
\`\`\`

::package-managers{command="dlx fixture 'north'"}
::
`
  );
}

/**
 * `duxt.theme` as a browser draws it, in both modes. `highlight` says that the
 * site also has `CONSUMER_HIGHLIGHT`.
 */
export async function checkConsumerTheme(
  browser: Browser,
  origin: string,
  { highlight = false } = {}
) {
  for (const colorScheme of ['light', 'dark'] as const) {
    const string =
      highlight && colorScheme === 'dark'
        ? NORD_STRING
        : EXPECTED[colorScheme]['duxt-cm-string'];
    const expected = {
      ...EXPECTED[colorScheme],
      'duxt-cm-string': string,
      ...OWN
    };
    const context = await browser.newContext({
      colorScheme,
      locale: 'en-GB',
      reducedMotion: 'reduce'
    });
    try {
      const page = await context.newPage();
      const fonts = new Set<string>();
      page.on('request', (request) => {
        if (request.resourceType() === 'font') fonts.add(request.url());
      });
      const response = await page.goto(`${origin}/theme`, { timeout: 60_000 });
      assert.equal(response?.status(), 200, '/theme');
      await hydrated(page);
      // Read in the same step as the wait: Vite may still reload the page.
      const handle = await page.waitForFunction(
        (names) => {
          const color = (element?: Element | null) =>
            element ? getComputedStyle(element).color : undefined;
          const string = (root: string) =>
            color(
              [...document.querySelectorAll(`${root} span`)].find(
                (span) =>
                  !span.children.length &&
                  // A theme may colour the quotes on their own.
                  /^'?north'?$/.test(span.textContent!.trim())
              )
            );
          const fence = string('pre.shiki');
          const runtime = string('.duxt-shell');
          const text = document.querySelector('.typeset p');
          const title = document.querySelector('h1');
          const loaded = [...document.fonts].some(
            ({ status }) => status === 'loaded'
          );
          if (!fence || !runtime || !text || !title || !loaded) return false;

          const probe = document.body.appendChild(
            document.createElement('span')
          );
          const tokens = Object.fromEntries(
            names.map((name) => {
              probe.style.color = `var(--${name})`;
              return [name, color(probe)];
            })
          );
          probe.className = 'rounded-lg';
          const radius = getComputedStyle(probe).borderTopLeftRadius;
          probe.remove();
          return {
            tokens,
            fence,
            runtime,
            radius,
            text: getComputedStyle(text).fontFamily,
            title: getComputedStyle(title).fontFamily,
            families: [
              ...new Set([...document.fonts].map(({ family }) => family))
            ]
          };
        },
        Object.keys(expected),
        { timeout: 60_000 }
      );
      const drawn = await handle.jsonValue();
      assert.ok(drawn);
      assert.deepEqual(
        drawn.tokens,
        expected,
        `${colorScheme}: the presets, under the tokens the site sets itself`
      );
      assert.equal(drawn.fence, string, `${colorScheme}: a Markdown fence`);
      assert.equal(drawn.runtime, string, `${colorScheme}: runtime code`);
      assert.equal(drawn.radius, '14px', `${colorScheme}: radius`);
      assert.match(drawn.text, /^"?Inter Variable/);
      assert.match(drawn.title, /^-apple-system/);
      assert.deepEqual(
        drawn.families.map((family) => family.replaceAll('"', '')),
        ['Inter Variable'],
        'Only the chosen font is on the page'
      );
      assert.ok(fonts.size, 'The font is loaded from a file');
      for (const url of fonts)
        assert.equal(new URL(url).origin, origin, `${url} is the site's own`);
    } finally {
      await context.close();
    }
  }
}

/** The font files and the stylesheets a build wrote. */
function built(site: string) {
  const root = join(site, '.output/public');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' });
  return {
    fonts: files.filter((file) => file.endsWith('.woff2')),
    licenses: files.filter((file) => file.endsWith('LICENSE.txt')),
    css: files
      .filter((file) => file.endsWith('.css'))
      .map((file) => readFileSync(join(root, file), 'utf8'))
      .join('\n')
  };
}

/** Only the chosen font ships. */
export function checkThemedBuild(site: string) {
  const { fonts, licenses, css } = built(site);
  assert.ok(
    fonts.some((file) => /inter/i.test(file)),
    'Inter is in the build'
  );
  assert.deepEqual(
    fonts.filter((file) => /geist/i.test(file)),
    [],
    'A font nobody chose stays out of the build'
  );
  assert.deepEqual(licenses, ['_fonts/inter/LICENSE.txt']);
  assert.match(css, /--duxt-preset-background:/);
}

/** Without `duxt.theme` the build sets no preset and ships no font. */
export function checkPlainBuild(site: string) {
  const { fonts, css } = built(site);
  assert.deepEqual(fonts, [], 'No font without a choice');
  assert.match(css, /var\(--duxt-preset-background/);
  assert.doesNotMatch(css, /--duxt-preset-[\w-]+:/);
}

/** A selection the catalogue does not hold stops the build and says why. */
export function checkThemeErrors({ site, nuxt }: ConsumerSite) {
  mkdirSync(join(site, 'app'), { recursive: true });
  for (const [theme, ...parts] of [
    ["{ base: 'mauve' }", 'duxt.theme.base', "'mauve'", 'neutral, zinc'],
    [
      "{ accent: { light: '#4f46e5' } }",
      'duxt.theme.accent.dark',
      'undefined',
      'both light and dark'
    ]
  ] as const) {
    writeFileSync(
      join(site, 'app/app.config.ts'),
      `export default defineAppConfig({ duxt: { theme: ${theme} } });\n`
    );
    const { status, output } = nuxt(['prepare']);
    assert.notEqual(status, 0, `${theme} must fail\n${output}`);
    for (const part of parts)
      assert.ok(output.includes(part), `${theme} names ${part}\n${output}`);
  }
}
