import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { tryResolveModule } from 'nuxt/kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import duxtUnfinishedBuild from '../modules/unfinished-build';

const modules = new URL('../modules/', import.meta.url).href;
let root: string;
let nitropack: string;
let hookable: string;
let jiti: string;

const ROUTES = {
  index: `'<a href="/fine">fine</a>'`,
  fine: `'fine'`,
  never: `new Promise(() => {})`,
  asks: `$fetch('/never')`,
  broken: `Promise.reject(createError({ statusCode: 500 }))`,
  text: `'__TEXT__'`,
  streamed: `stream((body) => body.close())`,
  open: `stream(() => {})`,
  cut: `stream((body) => body.error(new Error('foreign')))`,
  stop: `process.exit(0)`
};

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'duxt-unfinished-build-'));
  mkdirSync(join(root, 'routes'));
  for (const [name, body] of Object.entries(ROUTES))
    writeFileSync(
      join(root, 'routes', `${name}.ts`),
      `const stream = (end: (body: ReadableStreamDefaultController) => void) =>
  new Response(
    new ReadableStream({
      start(body) {
        body.enqueue(new TextEncoder().encode('a part'));
        setTimeout(() => end(body), 20);
      }
    }),
    { headers: { 'content-type': 'text/html' } }
  );
export default eventHandler((event) => {
  setHeader(event, 'content-type', 'text/html');
  return ${body};
});
`
    );
  mkdirSync(join(root, 'plugins'));
  writeFileSync(
    join(root, 'plugins/closing.ts'),
    `export default defineNitroPlugin(({ hooks }) => {
  hooks.hook('close', () =>
    (globalThis as { closing?: () => Promise<void> }).closing?.()
  );
});
`
  );

  // The Nitro, the hooks and the module loader that Nuxt builds with.
  const layer = fileURLToPath(new URL('..', import.meta.url));
  const nuxt = pathToFileURL((await tryResolveModule('nuxt', [layer]))!);
  const builder = await tryResolveModule('@nuxt/nitro-server', nuxt);
  const from = [pathToFileURL(builder!), nuxt];
  const resolve = async (name: string) =>
    pathToFileURL((await tryResolveModule(name, from))!).href;
  nitropack = await resolve('nitropack');
  hookable = await resolve('hookable');
  jiti = await resolve('jiti');
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/**
 * Runs a program that builds sites as Nuxt does: Nitro works inside the hook
 * `build:done`. In `steps`, `build(routes)` starts a build and returns its
 * promise, and `watching()` counts what listens for the end of the process.
 */
async function program(steps: string) {
  const dir = mkdtempSync(join(root, 'program-'));
  writeFileSync(
    join(dir, 'program.mjs'),
    `import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { createNitro, prepare, prerender } from ${JSON.stringify(nitropack)};
import { createHooks } from ${JSON.stringify(hookable)};
import { createJiti } from ${JSON.stringify(jiti)};

const load = (name) => createJiti(${JSON.stringify(modules)}).import(name, { default: true });
const duxtParallelPrerender = await load('./parallel-prerender.ts');
const duxtUnfinishedBuild = await load('./unfinished-build.ts');

const root = ${JSON.stringify(root)};
let builds = 0;
async function build(routes, options = {}) {
  const hooks = createHooks();
  const nuxt = { options: { dev: false }, hooks, hook: hooks.hook.bind(hooks) };
  // In the order of the layer.
  duxtParallelPrerender({}, nuxt);
  duxtUnfinishedBuild({}, nuxt);
  options.setup?.(nuxt);
  const own = ${JSON.stringify(dir)} + '/' + (options.folder ?? builds++);
  const nitro = await createNitro({
    rootDir: root,
    srcDir: root,
    buildDir: own,
    output: { dir: own, serverDir: own + '/server', publicDir: own + '/public' },
    preset: 'static',
    logLevel: 0,
    compatibilityDate: '2026-01-01',
    rollupConfig: { output: { entryFileNames: options.name ?? 'index.mjs' } },
    replace: { __TEXT__: options.text ?? '' },
    prerender: { routes, crawlLinks: true, concurrency: 4, failOnError: true }
  });
  await hooks.callHook('nitro:init', nitro);
  let renderer;
  nitro.hooks.hook('prerender:init', (own) => (renderer = own));
  hooks.hook('build:done', async () => {
    await hooks.callHook('nitro:build:before', nitro);
    await prepare(nitro);
    await prerender(nitro);
  });
  try {
    await hooks.callHook('build:done');
  } finally {
    await nitro.close();
  }
  const { output, rollupConfig } = renderer.options;
  return {
    routes: nitro._prerenderedRoutes.map(({ route }) => route).sort().join(' '),
    file: (name) => readFileSync(own + '/public/' + name, 'utf8'),
    // As \`@nuxtjs/sitemap\` finds it.
    entry: output.serverDir + '/' + rollupConfig.output.entryFileNames
  };
}
const listeners = () =>
  process.listenerCount('exit') + process.listenerCount('beforeExit');
const before = listeners();
const watching = () => listeners() - before;
${steps}
`
  );
  const child = spawn(process.execPath, [join(dir, 'program.mjs')], {
    timeout: 30_000,
    env: { ...process.env, DUXT_PRERENDER_WORKERS: '' }
  });
  const closed = new Promise((resolve) => child.on('close', resolve));
  const [stdout, stderr] = await Promise.all([
    text(child.stdout),
    text(child.stderr)
  ]);
  return { code: await closed, stdout, stderr };
}
const STOPPED =
  'duxt: the build ended before it was done: it waited for something that never came';

describe.concurrent('a build', () => {
  it('fails when a page never finishes, and names it', async ({ expect }) => {
    const { code, stderr } = await program(`build(['/', '/never']);`);
    expect(stderr).toBe(`${STOPPED} while it rendered /never.\n`);
    expect(code).toBe(1);
  });

  it('names the page, not what it asked for', async ({ expect }) => {
    const { stderr } = await program(`build(['/asks']);`);
    expect(stderr).toBe(`${STOPPED} while it rendered /asks.\n`);
  });

  // Nitro has the answer by then, and waits for the rest of the page.
  it('fails when a page that streams never ends', async ({ expect }) => {
    const { code, stderr } = await program(`build(['/open']);`);
    expect(stderr).toBe(`${STOPPED} while it rendered /open.\n`);
    expect(code).toBe(1);
  });

  it('writes a page that streams', async ({ expect }) => {
    const { code, stdout, stderr } =
      await program(`const { file } = await build(['/streamed']);
console.log(file('streamed/index.html'), watching());`);
    expect([code, stdout, stderr]).toEqual([0, 'a part 0\n', '']);
  });

  // Nitro logs the error and goes on without the page, as it does on its own.
  it('leaves it to Nitro when a page that streams breaks off', async ({
    expect
  }) => {
    const { code, stdout, stderr } =
      await program(`const { routes } = await build(['/cut', '/fine']);
console.log(routes, watching());`);
    expect(stdout).toBe('/fine 0\n');
    expect(stderr).toContain('Error: foreign');
    expect(stderr).not.toContain(STOPPED);
    expect(code).toBe(0);
  });

  // Other modules ask the renderer as well, and read what they like.
  it('answers as the renderer does', async ({ expect }) => {
    const { code, stdout, stderr } =
      await program(`const { entry } = await build(['/']);
const { localFetch } = await import(entry);
const answer = await localFetch('/streamed', { method: 'GET' });
const copy = answer.clone();
console.log(
  answer instanceof Response,
  answer.status,
  answer.headers.get('content-type'),
  answer.bodyUsed
);
console.log(await answer.text(), answer.bodyUsed, await copy.text());
console.log(await answer.text().catch((error) => error.name), watching());
const missed = [];
for (const read of ['arrayBuffer', 'blob', 'bytes', 'formData', 'json', 'text']) {
  const reading = (await localFetch('/streamed'))[read]();
  if (!watching()) missed.push(read);
  await reading.catch(() => {});
}
console.log(missed, watching());`);
    expect(stdout.split('\n')).toEqual([
      'true 200 text/html false',
      'a part true a part',
      'TypeError 0',
      '[] 0',
      ''
    ]);
    expect(stderr).toBe('');
    expect(code).toBe(0);
  });

  it('fails when a close hook never finishes', async ({ expect }) => {
    const { code, stderr } = await program(
      `globalThis.closing = () => new Promise(() => {}); build(['/fine']);`
    );
    expect(stderr).toBe(`${STOPPED}.\n`);
    expect(code).toBe(1);
  });

  // Node has one for a program that waits for the build, as `duxt prerender` does.
  it.each([
    [13, `await build(['/never']);`],
    [3, `process.exitCode = 3; build(['/never']);`]
  ])('keeps the exit code %i', async (code, steps) => {
    const ended = await program(steps);
    expect(ended.stderr).toContain(`${STOPPED} while it rendered /never.`);
    expect(ended.code).toBe(code);
  });

  it.each([
    ['one renderer', ''],
    ['two threads', `process.env.DUXT_PRERENDER_WORKERS = '2';`],
    ['a renderer with a name of its own', `options.name = 'site.mjs';`],
    ['a quote in that name', `options.name = "builder's-page.mjs";`],
    ['a hash in that name', `options.name = 'site#1.mjs';`],
    ['a folder in that name', `options.name = 'other/große Seite.mjs';`],
    [
      'the module in it twice',
      `options.setup = (nuxt) => duxtUnfinishedBuild({}, nuxt);`
    ]
  ])('leaves nothing behind with %s', async (_what, prepared) => {
    const { code, stdout, stderr } =
      await program(`const options = {}; ${prepared}
const { routes } = await build(['/'], options);
console.log(routes, watching());`);
    expect(stderr).toBe('');
    expect(stdout).toBe('/ /fine 0\n');
    expect(code).toBe(0);
  });

  // `@nuxtjs/sitemap` imports the renderer in a worker of its own.
  it('leaves another thread alone', async ({ expect }) => {
    const { code, stdout, stderr } =
      await program(`const { entry } = await build(['/']);
const worker = new Worker(
  \`import { parentPort } from 'node:worker_threads';
const { localFetch } = await import(\${JSON.stringify(entry)});
parentPort.postMessage(await (await localFetch('/fine')).text());
localFetch('/never');\`,
  { eval: true }
);
worker.on('message', console.log).on('exit', console.log);`);
    expect(stderr).toBe('');
    expect(stdout).toBe('fine\n0\n');
    expect(code).toBe(0);
  });

  const foreign = `({ name }) => {
  if (name === 'build:done') throw new Error('foreign');
}`;
  it.each([
    ['a page', `['/broken']`, '', 'Exiting due to prerender errors.'],
    [
      'a close hook',
      `['/fine']`,
      `globalThis.closing = () => Promise.reject(new Error('foreign'));`,
      'foreign'
    ],
    [
      'another hook',
      `['/fine']`,
      `nuxt.hook('build:done', () => Promise.reject(new Error('foreign')));`,
      'foreign'
    ],
    [
      'who listens before',
      `['/fine']`,
      `nuxt.hooks.beforeEach(${foreign});`,
      'foreign'
    ],
    [
      'who listens after',
      `['/fine']`,
      `nuxt.hooks.afterEach(${foreign});`,
      'foreign'
    ]
  ])(
    'leaves it to the program when it fails for %s',
    async (_who, routes, setup, message) => {
      const { code, stdout, stderr } =
        await program(`const error = await build(${routes}, {
  setup(nuxt) { ${setup} }
}).catch((error) => error);
console.log(error.message, watching());`);
      expect(stderr).toBe('');
      expect(stdout).toContain(`${message} 0\n`);
      expect(code).toBe(0);
    }
  );

  it('says nothing about a program that ends itself', async ({ expect }) => {
    const { code, stderr } = await program(`build(['/never', '/stop']);`);
    expect([code, stderr]).toEqual([0, '']);
  });

  it('forgets that it was idle once there is work again', async ({
    expect
  }) => {
    const { code, stderr } = await program(`process.once('beforeExit', () =>
  setTimeout(() => process.exit(0), 50)
);
build(['/never']);`);
    expect([code, stderr]).toEqual([0, '']);
  });

  // Node keeps the renderer of the first one.
  it('names the page of a second build in one folder', async ({ expect }) => {
    const { code, stderr } =
      await program(`await build(['/fine'], { folder: 'one' });
build(['/never'], { folder: 'one' });`);
    expect(stderr).toBe(`${STOPPED} while it rendered /never.\n`);
    expect(code).toBe(1);
  });

  // Node imports a file only once. Threads start without what it remembers.
  it.each([['2,2,2,2'], ['1,2,2'], ['2,1,2']])(
    'renders what each build in one folder has on %s threads',
    async (threads) => {
      const { code, stdout, stderr } =
        await program(`for (const [index, workers] of [${threads}].entries()) {
  process.env.DUXT_PRERENDER_WORKERS = workers;
  const { file } = await build(['/text'], { folder: 'one', text: \`build \${index}\` });
  console.log(file('text/index.html'), watching());
}`);
      const pages = threads.split(',').map((_, index) => `build ${index} 0\n`);
      expect([code, stdout, stderr]).toEqual([0, pages.join(''), '']);
    }
  );

  it('is judged apart from the others in its process', async ({ expect }) => {
    const { code, stderr } = await program(`build(['/never']);
await Promise.allSettled([build(['/fine']), build(['/broken'])]);`);
    expect(stderr).toBe(`${STOPPED} while it rendered /never.\n`);
    expect(code).toBe(1);
  });
});

it('does nothing on a dev server', () => {
  const nuxt = { options: { dev: true } } as unknown as Nuxt;
  expect(() => duxtUnfinishedBuild({}, nuxt)).not.toThrow();
});
