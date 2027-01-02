import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { linkFixtureDependencies } from './fixtures/dependencies';
import duxtWorkerRedirects, {
  takeRedirects
} from '../modules/worker-redirects';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const run = promisify(execFile);

const to = (target: string, statusCode = 301) => ({
  redirect: { to: target, statusCode }
});

/** What a page with `redirectFrom` and a site's own rules can look like. */
const routeRules = {
  '/old': to('/new'),
  '/de-DE/old': to('/de-DE/new'),
  '/0.9.x/old.page_1': to('/0.9.x/new'),
  '/Old/Case': to('/New/Case'),
  '/target': to('/new?keep=1&same=rule#part'),
  '/away': to('https://example.com/elsewhere'),
  '/lost': to('/nowhere'),
  '/section': to('/section/first'),
  '/site': to('/new'),
  '/wild/**': to('/new/**'),
  '/wild/exact': to('/exact'),
  '/param/:id': to('/any'),
  '/param/one': to('/one'),
  '/temporary': to('/new', 307),
  '/short': { redirect: '/new' },
  '/more': { ...to('/new'), headers: { 'x-more': '1' } },
  '/twice': to('/first'),
  '/TWICE': to('/second'),
  // One folder in two spellings, and once more in the other order. Each
  // target keeps its own.
  '/Guide/from-one': to('/Guide/to-one'),
  '/guide/from-two': to('/guide/to-two'),
  '/notes/from-two': to('/notes/to-two'),
  '/Notes/from-one': to('/Notes/to-one'),
  '/%65ncoded': to('/new'),
  '/ä/old': to('/new'),
  '/plain': { headers: { 'x-plain': '1' } },
  '/cached/**': { swr: 60 },
  '/cached/old': to('/new'),
  '/**': { headers: { 'x-every': '1', 'cache-control': 'max-age=60' } }
};

/** What the layer records about them: all are its own but one. */
const tables = {
  redirects: Object.keys(routeRules).filter(
    (path) => !['/section', '/site'].includes(path)
  ),
  sectionTargets: { '/section': '/section/first' }
};

/** Every rule's own path, and the ways a request can spell one. */
const addresses = [
  ...Object.keys(routeRules).filter((path) => !/[*:]/.test(path)),
  // Slashes, case and escapes.
  '/old/',
  '/old//',
  '//old',
  '/OLD',
  '/old/case',
  '/%6fld',
  '/old%2f',
  '/de-DE%2Fold',
  '/wild//exact',
  '/wild%2Fexact',
  '/encoded',
  '/%C3%A4/old',
  '/guide/from-one',
  '/GUIDE/FROM-TWO/',
  '/notes/from-one',
  '/NOTES/FROM-TWO/',
  // A query, which the redirect passes on.
  '/old?a=1&b=%C3%A4',
  '/old/?a=1',
  '/target?same=request&more=1',
  // The payload of a page that redirects.
  '/old/_payload.json',
  '/old/_payload.json?hash',
  '/OLD/_payload.json/',
  '/wild/exact/_payload.json',
  '/guide/from-one/_payload.json',
  '/Notes/from-two/_payload.json',
  '/more/_payload.json',
  '/temporary/_payload.json',
  // A wildcard or a parameter beside the exact path.
  '/wild',
  '/wild/other',
  '/wild/exact/',
  '/param/two',
  '/param/one/',
  // No redirect at all.
  '/',
  '/new',
  '/older',
  '/old/er',
  '/_payload.json',
  '/constructor',
  '/nowhere'
];

/** What a sitemap lists before anybody asks for its redirects. */
const listed = [
  '/new',
  '/old',
  '/de-DE/new',
  '/de-DE/old',
  '/de-DE/param/one',
  '/temporary'
];

describe('on a Worker built by the installed Nuxt', () => {
  let root: string;
  /** By build and base, what a new isolate answers and what it answers again. */
  const answers: Record<string, Record<string, [string[], string[]]>> = {};

  // Called in a process of its own: a Worker changes the globals it runs under.
  const caller = `
    import { registerHooks } from 'node:module';
    registerHooks({
      resolve: (specifier, context, next) =>
        specifier.startsWith('cloudflare:')
          ? { url: 'data:text/javascript,export const env = process.env', shortCircuit: true }
          : next(specifier, context)
    });
    const [entry, addresses] = process.argv.slice(1);
    const { default: worker } = await import(entry);
    const rounds = [[], []];
    for (const answers of rounds)
      for (const address of JSON.parse(addresses))
        for (const method of ['GET', 'HEAD', 'POST']) {
          const response = await worker.fetch(
            new Request('https://site.test' + address, { method, redirect: 'manual' }),
            {},
            { waitUntil() {}, passThroughOnException() {} }
          );
          // A rendered page names its own build.
          const text = response.headers.has('location') || address.startsWith('/probe') ? await response.text() : '';
          answers.push([method, address, response.status, JSON.stringify([...response.headers]), text].join(' '));
        }
    // An exit cuts off what the pipe has not taken yet.
    process.stdout.write(JSON.stringify(rounds), () => process.exit());
  `;

  async function build(name: 'config' | 'table') {
    const site = join(root, name);
    mkdirSync(join(site, 'server/routes/probe'), { recursive: true });
    mkdirSync(join(site, 'pages'));
    mkdirSync(join(site, 'modules'));
    linkFixtureDependencies(site);
    const files = {
      'package.json': JSON.stringify({ name, private: true, type: 'module' }),
      'nuxt.config.ts': `export default ${JSON.stringify({
        modules:
          name === 'table'
            ? [join(packageDir, 'modules/worker-redirects.ts')]
            : [],
        telemetry: false,
        sourcemap: false,
        compatibilityDate: '2026-09-02',
        nitro: { preset: 'cloudflare-module' },
        i18n: {
          locales: [{ code: 'en-GB' }, { code: 'de-DE' }],
          defaultLocale: 'en-GB'
        },
        routeRules
      })}`,
      'tables.json': JSON.stringify(tables),
      'modules/tables.ts': `import { readFileSync } from 'node:fs';
        export default (_options, nuxt) => {
          const tables = new URL('../tables.json', import.meta.url);
          nuxt._duxtRedirectTables = JSON.parse(readFileSync(tables, 'utf8'));
        };`,
      'app.vue': '<template><NuxtPage /></template>',
      'pages/new.vue': '<template><p>New</p></template>',
      'server/routes/probe/rules.get.ts':
        'export default defineEventHandler(() => Object.keys(useRuntimeConfig().nitro.routeRules).sort());',
      'server/routes/probe/sitemap.get.ts': `export default defineEventHandler(async () => {
        const context = { urls: ${JSON.stringify(listed.map((loc) => ({ loc })))} };
        await useNitroApp().hooks.callHook('sitemap:resolved', context);
        return context.urls.map(({ loc }) => loc);
      });`
    };
    for (const [file, content] of Object.entries(files))
      writeFileSync(join(site, file), content);
    await run(
      process.execPath,
      [join(packageDir, 'node_modules/nuxt/bin/nuxt.mjs'), 'build'],
      { cwd: site, env: { ...process.env, NODE_ENV: 'production' } }
    );
    const ask = async (base: string) => {
      const { stdout } = await run(
        process.execPath,
        [
          '--input-type=module',
          '--eval',
          caller,
          join(site, '.output/server/index.mjs'),
          JSON.stringify([
            ...addresses.map((address) => base + address),
            ...(base ? [base, '/old', `${base}ment/old`] : []),
            '/probe/rules',
            '/probe/sitemap'
          ])
        ],
        { env: { ...process.env, NUXT_APP_BASE_URL: `${base}/` } }
      );
      return JSON.parse(stdout) as [string[], string[]];
    };
    const [atRoot, below] = await Promise.all([ask(''), ask('/base')]);
    answers[name] = { atRoot, below };
  }

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'duxt-worker-redirects-'));
    await Promise.all([build('config'), build('table')]);
  }, 180_000);
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const probe = (name: string, route: string) =>
    JSON.parse(
      answers[name]!.atRoot![0].find((answer) =>
        answer.startsWith(`GET /probe/${route} 200 `)
      )!.replace(/^.*?\]\] /, '')
    ) as string[];

  it('takes the redirects out of the runtime config', () => {
    const left = probe('table', 'rules');

    expect(
      probe('config', 'rules').filter((path) => !left.includes(path))
    ).toEqual(
      [
        '/old',
        '/de-DE/old',
        '/0.9.x/old.page_1',
        '/Old/Case',
        '/target',
        '/away',
        '/lost',
        '/section',
        '/wild/exact',
        '/param/one',
        '/cached/old',
        '/Guide/from-one',
        '/guide/from-two',
        '/notes/from-two',
        '/Notes/from-one'
      ]
        .flatMap((path) => [path, `${path}/_payload.json`])
        .sort()
    );
  });

  it.each([
    ['atRoot', ''],
    ['below', '/base']
  ])('answers every address as the runtime config did (%s)', (where, base) => {
    const answered = (name: string, round = 0) =>
      answers[name]![where]![round]!.filter(
        (answer) => !answer.includes('/probe/')
      );

    for (const start of [
      `GET ${base}/old 301 .*"/new"`,
      `GET ${base}/old/_payload.json 301 .*"/new"`,
      `GET ${base}/old\\?a=1&b=%C3%A4 301 .*"/new\\?a=1&b=%C3%A4"`,
      `GET ${base}/wild/exact 301 .*"/exact"`,
      `GET ${base}/wild/other 301 .*"/new/other"`,
      `GET ${base}/lost 301 .*"/nowhere"`,
      `GET ${base}/guide/from-one 301 .*"/Guide/to-one"`,
      `GET ${base}/GUIDE/FROM-TWO/ 301 .*"/guide/to-two"`,
      `GET ${base}/notes/from-one 301 .*"/Notes/to-one"`,
      `GET ${base}/NOTES/FROM-TWO/ 301 .*"/notes/to-two"`,
      `GET ${base}/nowhere 404 `,
      `GET ${base}/older 404 `,
      `GET ${base}/new 200 `
    ])
      expect(answered('config')).toContainEqual(
        expect.stringMatching(new RegExp(`^${start}`))
      );
    expect(answered('table')).toEqual(answered('config'));
    expect(answered('table', 1)).toEqual(answered('table'));
  });

  // @nuxtjs/sitemap itself drops what the rules left in the config redirect.
  it('leaves what the table redirects out of a sitemap', () => {
    expect(probe('config', 'sitemap')).toEqual(listed);
    expect(probe('table', 'sitemap')).toEqual([
      '/new',
      '/de-DE/new',
      '/temporary'
    ]);
  });
});

describe('takeRedirects', () => {
  const twin = (target: string) => ({ ssr: true, ...to(target) });
  /** With every rule written by the layer. */
  const take = (rules: Record<string, unknown>, fold = true) =>
    takeRedirects(rules, new Set(Object.keys(rules)), fold);

  it('takes a permanent redirect and the rule for its payload', () => {
    expect(
      take({
        '/Old': { ...to('/new'), proxy: undefined },
        '/Old/_payload.json': twin('/new'),
        '/**': { headers: {} }
      })
    ).toEqual({
      redirects: { '/old': '/new' },
      payload: true,
      routeRules: { '/**': { headers: {} } }
    });
  });

  it.each<[string, Record<string, unknown>]>([
    ['another status', { '/old': to('/new', 302) }],
    ['another option', { '/old': { ...to('/new'), prerender: false } }],
    [
      'an option of the redirect',
      { '/old': { redirect: { ...to('/new').redirect, external: true } } }
    ],
    ['a wildcard', { '/old/**': to('/new') }],
    ['a target that keeps the rest', { '/old': to('/new/**') }],
    ['a parameter', { '/old/:page': to('/new') }],
    ['an encoded path', { '/%6fld': to('/new') }],
    ['a path outside ASCII', { '/früher': to('/new') }],
    ['a dot segment', { '/./old': to('/new') }],
    ['the root', { '/': to('/new') }],
    ['no redirect', { '/old': { ssr: false }, '/other': undefined }]
  ])('leaves a rule with %s', (_case, rules) => {
    expect(take(rules)).toEqual({
      redirects: {},
      payload: false,
      routeRules: rules
    });
  });

  it('leaves what the site wrote, and its payload rule', () => {
    const site = { '/site': to('/new'), '/site/_payload.json': twin('/new') };
    const rules = {
      '/old': to('/new'),
      '/old/_payload.json': twin('/new'),
      ...site
    };

    expect(takeRedirects(rules, new Set(['/old', '/gone']), true)).toEqual({
      redirects: { '/old': '/new' },
      payload: true,
      routeRules: site
    });
  });

  it.each([
    ['/old/', true],
    ['/OLD', true],
    ['/%6fld', true],
    ['/a/../old', true],
    ['/a/%2E%2e/old', true],
    ['/OLD', false]
  ])(
    'leaves both rules where %s is the same path (folded: %s)',
    (path, fold) => {
      const same = fold || path !== '/OLD';
      const rules = { '/old': to('/new'), [path]: { headers: {} } };

      expect(take(rules, fold).redirects).toEqual(
        same ? {} : { '/old': '/new' }
      );
    }
  );

  it.each<[string, unknown]>([
    ['has none', undefined],
    ['has one to elsewhere', twin('/elsewhere')],
    ['has one with a header', { ...twin('/new'), headers: {} }]
  ])('leaves every payload rule where a redirect %s', (_case, rule) => {
    const payloads = {
      '/old/_payload.json': twin('/new'),
      ...(rule ? { '/other/_payload.json': rule } : {})
    };

    expect(
      take({ '/old': to('/new'), '/other': to('/new'), ...payloads })
    ).toEqual({
      redirects: { '/old': '/new', '/other': '/new' },
      payload: false,
      routeRules: payloads
    });
  });
});

describe('the build the module changes', () => {
  interface NitroOptions {
    preset: string;
    dev?: boolean;
    static?: boolean;
    plugins: string[];
    virtual: Record<string, () => string>;
  }
  const nuxtPlugin = '/nitro-server/dist/runtime/plugins/route-rules';
  const ownPlugin = join(
    packageDir,
    'modules/runtime/worker-redirects/plugin.ts'
  );

  function configure(overrides: Partial<NitroOptions> = {}) {
    const options: NitroOptions = {
      preset: 'cloudflare-module',
      plugins: ['/site/first.ts', nuxtPlugin, '/site/last.ts'],
      virtual: { '#internal/nuxt/route-rules.mjs': () => '' },
      ...overrides
    };
    const nuxt = {
      options: {
        buildDir: '/site/.nuxt',
        build: { templates: [] },
        router: { options: {} }
      },
      hook(name: string, setup: (nitro: unknown) => void) {
        if (name === 'nitro:init') setup({ options, hooks: { hook() {} } });
      }
    };
    duxtWorkerRedirects(
      {},
      nuxt as unknown as Parameters<typeof duxtWorkerRedirects>[1]
    );
    return options;
  }

  it('puts its plugin right behind the one of Nuxt', () => {
    const options = configure();

    expect(options.plugins).toEqual([
      '/site/first.ts',
      nuxtPlugin,
      ownPlugin,
      '/site/last.ts'
    ]);
    expect(options.virtual).toHaveProperty('#duxt/worker-redirects');
  });

  it.each<[string, Partial<NitroOptions>]>([
    ['another preset', { preset: 'node-server' }],
    ['development', { dev: true }],
    ['static output', { static: true }],
    ['a Nuxt without its own matcher', { plugins: ['/site/first.ts'] }],
    ['a Nuxt that does not share its matcher', { virtual: {} }]
  ])('leaves %s alone', (_case, overrides) => {
    const options = configure(overrides);

    expect(options.plugins).not.toContain(ownPlugin);
    expect(options.virtual).not.toHaveProperty('#duxt/worker-redirects');
  });
});
