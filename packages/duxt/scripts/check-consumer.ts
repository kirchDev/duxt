import assert from 'node:assert/strict';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { browserPath, launchBrowser } from '../build/browser.ts';
import { served, stageConsumerSite } from './consumer-site.ts';
import { checkConsumerDev } from './consumer-dev.ts';
import { checkConsumerPrerender } from './consumer-prerender.ts';
import {
  checkConsumerTheme,
  checkPlainBuild,
  checkThemedBuild,
  checkThemeErrors,
  CONSUMER_CSS,
  CONSUMER_HIGHLIGHT,
  CONSUMER_THEME,
  writeConsumerTheme
} from './consumer-theme.ts';

/**
 * Does a site build against the layer AS PUBLISHED (#179)?
 *
 * The workspace build of `apps/www` reads the layer from `packages/duxt`, where
 * the repository's own `tsconfig.json` maps `@duxt/*` — so a component whose
 * `defineProps<T>()` imports `T` through that alias builds here and fails in
 * every consumer, where Vue's SFC compiler resolves `T` through tsconfig and
 * nothing maps `@duxt`. 0.13.0 shipped exactly that.
 *
 * So this runs `nuxt build` on a minimal site outside the repository that has
 * the packed layer under its own `node_modules` (`consumer-site.ts`), with
 * nothing but `extends: ['@kirchdev/duxt']`.
 */
async function checkConsumer() {
  const consumer = stageConsumerSite('check:consumer');
  const { site, tarball } = consumer;
  const manifest = { name: consumer.layer };

  try {
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `export default defineNuxtConfig({ extends: [${JSON.stringify(manifest.name)}] });\n`
    );
    mkdirSync(join(site, 'docs'));
    writeFileSync(
      join(site, 'docs/index.md'),
      '---\ntitle: Consumer\n---\n\nA site that only extends the published layer.\n'
    );

    mkdirSync(join(site, 'app/components'), { recursive: true });
    copyFileSync(
      new URL('./consumer-showcase.vue', import.meta.url),
      join(site, 'app/components/FixtureShowcaseDemo.vue')
    );
    writeFileSync(
      join(site, 'app/app.config.ts'),
      `export default defineAppConfig({
    duxt: { theme: ${CONSUMER_THEME}, landing: { showcase: [
      { title: 'First showcase', demo: { type: 'component', name: 'FixtureShowcaseDemo', props: { label: 'First demo' } } },
      { title: 'Second showcase', demo: { type: 'component', name: 'FixtureShowcaseDemo', props: { label: 'Second demo' } } },
      { title: 'Reversed showcase', reverse: true, demo: { type: 'component', name: 'FixtureShowcaseDemo' } },
      { title: 'Right showcase', reverse: false, demo: { type: 'component', name: 'FixtureShowcaseDemo' } },
      { title: 'Full showcase', full: true, demo: { type: 'component', name: 'FixtureShowcaseDemo' } }
    ] } }
  });\n`
    );

    writeConsumerTheme(site);
    await checkConsumerDev(consumer);

    mkdirSync(join(site, 'app/pages'), { recursive: true });
    copyFileSync(
      new URL('../../../apps/demo/fixtures/landing/index.vue', import.meta.url),
      join(site, 'app/pages/index.vue')
    );
    writeFileSync(
      join(site, 'docs/index.md'),
      '---\ntitle: Markdown landing\nlayout: landing\n---\n\n# Shadowed Markdown landing\n'
    );
    writeFileSync(
      join(site, 'docs/guide.md'),
      '---\ntitle: Guide\ndescription: The harbour guide.\n---\n'
    );
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `export default defineNuxtConfig({
        extends: [${JSON.stringify(manifest.name)}],
        css: ['${CONSUMER_CSS}'],
        ${CONSUMER_HIGHLIGHT},
        nitro: { prerender: { routes: ['/'], failOnError: true } }
      });\n`
    );

    const built = consumer.nuxt(['build']);
    if (built.status !== 0) {
      throw new Error(
        `check:consumer: \`nuxt build\` failed in ${site} (exit ${built.status}).\n${built.output}`
      );
    }

    if (!existsSync(join(site, '.output/server/index.mjs'))) {
      throw new Error(
        'check:consumer: `nuxt build` exited 0 but wrote no server.'
      );
    }
    const root = readFileSync(join(site, '.output/public/index.html'), 'utf8');
    assert.ok(
      /<h1[^>]*>Harbour Docs<\/h1>/.test(root),
      'The Vue index owns the root even when the Markdown index opts in'
    );
    checkThemedBuild(site);
    // The development server above has already found this browser.
    const browser = await launchBrowser(browserPath()!);
    try {
      await served(site, (origin) =>
        checkConsumerTheme(browser, origin, { highlight: true })
      );
    } finally {
      await browser.close();
    }

    rmSync(join(site, 'app/pages/index.vue'));
    mkdirSync(join(site, 'landing'));
    copyFileSync(
      new URL(
        '../../../apps/demo/fixtures/landing/separate-domains.mdc',
        import.meta.url
      ),
      join(site, 'landing/index.md')
    );
    writeFileSync(
      join(site, 'app/app.config.ts'),
      "export default defineAppConfig({ duxt: { deployment: 'landing', locales: ['en-GB'] } });\n"
    );
    writeFileSync(
      join(site, 'nuxt.config.ts'),
      `export default defineNuxtConfig({
        extends: [${JSON.stringify(manifest.name)}],
        runtimeConfig: { public: { duxtDocsOrigin: 'https://docs.example.test' } },
        nitro: { prerender: { routes: ['/'], failOnError: true } }
      });\n`
    );
    const split = consumer.nuxt(['build'], {
      NUXT_PUBLIC_DUXT_DOCS_ORIGIN: undefined
    });
    assert.equal(split.status, 0, split.output);
    checkPlainBuild(site);
    const landing = readFileSync(
      join(site, '.output/public/index.html'),
      'utf8'
    );
    assert.match(landing, /<h1[^>]*>Harbour home<\/h1>/);
    for (const target of [
      'https://docs.example.test/',
      'https://docs.example.test/_duxt/search?search=1',
      'https://docs.example.test/guide',
      'https://docs.example.test/guide/install?from=hero#requirements',
      '#features'
    ]) {
      assert.ok(
        landing.includes(`href="${target}"`),
        `Landing has a link to ${target}`
      );
    }

    // A core-only site that still configures the API reference fails, naming
    // the package — through either input Nuxt reads app config from (#129,
    // review rounds 1 and 2): the app.config file and `appConfig` in
    // nuxt.config.
    const nuxtConfig = (appConfig = '') =>
      `export default defineNuxtConfig({ extends: [${JSON.stringify(manifest.name)}]${appConfig} });\n`;
    for (const [input, write] of [
      [
        'app/app.config.ts',
        () => {
          mkdirSync(join(site, 'app'), { recursive: true });
          writeFileSync(
            join(site, 'app/app.config.ts'),
            "export default defineAppConfig({ duxt: { requestSamples: ['curl'] } });\n"
          );
        }
      ],
      [
        'appConfig in nuxt.config.ts',
        () => {
          rmSync(join(site, 'app'), { recursive: true, force: true });
          writeFileSync(
            join(site, 'nuxt.config.ts'),
            nuxtConfig(", appConfig: { duxt: { requestSamples: ['curl'] } }")
          );
        }
      ]
    ] as const) {
      write();
      const prepared = consumer.nuxt(['prepare']);
      if (
        prepared.status === 0 ||
        !prepared.output.includes('@kirchdev/duxt-api-reference')
      )
        throw new Error(
          `check:consumer: \`duxt.requestSamples\` set through ${input} on a ` +
            'site without @kirchdev/duxt-api-reference must fail prepare naming ' +
            `that package (exit ${prepared.status}).\n${prepared.output}`
        );
    }

    writeFileSync(join(site, 'nuxt.config.ts'), nuxtConfig());
    checkThemeErrors(consumer);

    console.log(
      `check:consumer: a site extending the packed ${manifest.name} (${tarball}) builds, ` +
        'draws its theme presets and one code pair in both modes, and fails naming the API reference ' +
        'when it configures one without it.'
    );
  } finally {
    consumer.remove();
  }
}

const part = process.env.CI_CHECK_PART;
if (!part || part === 'consumer') await checkConsumer();
if (part !== 'consumer') checkConsumerPrerender(part);
