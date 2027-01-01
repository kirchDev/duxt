import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { threadId, Worker } from 'node:worker_threads';
import type { Nuxt } from '@nuxt/schema';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi
} from 'vitest';
import { createRenderPool } from '../build/prerender/render-pool';
import duxtParallelPrerender from '../modules/parallel-prerender';
import { importNitropack } from '../modules/redirects';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'duxt-render-pool-'));
  vi.stubEnv('DUXT_PRERENDER_WORKERS', undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

/** The lines the threads of a test appended to a file. */
const lines = (name: string) =>
  existsSync(join(root, name))
    ? readFileSync(join(root, name), 'utf8').trim().split('\n')
    : [];

describe('the pool', () => {
  /**
   * Against a stand-in for the bundle Nitro builds, on real threads. `/thread`
   * names the one it ran on, and `/slow` keeps one busy until `/open`. A query
   * makes another address of the same route.
   */
  const RENDERER = `
import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';

const note = (name) =>
  appendFileSync(new URL('./' + name, import.meta.url), threadId + '\\n');
process.on('exit', () => note('ended'));
const gate = Promise.withResolvers();
// A minute passes in less than a second.
const { setTimeout: wait } = globalThis;
const hurry = () => {
  globalThis.setTimeout = (task, ms) => wait(task, ms / 100);
  return new Promise(() => {});
};
let closing;
const routes = {
  '/thread': () => new Response(String(threadId)),
  '/page': () => new Response('<p>é</p>', { headers: [
    ['content-type', 'text/html'],
    ['set-cookie', 'a=1'],
    ['set-cookie', 'b=2'],
    ['x-nitro-prerender', '/docs/_og/s/o_' + threadId + '.png, /thread?next']
  ] }),
  '/slow': () => gate.promise.then(() => new Response(String(threadId))),
  '/open': () => (gate.resolve(), new Response()),
  '/later': () => new Promise((resolve) => setTimeout(resolve, 200))
    .then(() => new Response('done')),
  '/never': hurry,
  '/held': () => {
    setInterval(() => {}, 1000);
    return new Response();
  },
  '/lingers': () => {
    setTimeout(() => note('lingered'), 300);
    return new Response();
  },
  '/never-closed': () => {
    closing = hurry;
    return new Response();
  },
  '/fails-to-close': () => {
    closing = () => { throw new Error('close failed'); };
    return new Response();
  },
  '/unheld': () => {
    hurry();
    return new Promise((resolve) => setTimeout(resolve, 40_000).unref())
      .then(() => new Response('done'));
  },
  '/image': () => new Response(new Uint8Array([0, 255, 128])),
  '/moved': () => new Response(null, { status: 308, headers: { location: '/page' } }),
  '/empty': () => new Response(null, { status: 204 }),
  '/missing': () => new Response('gone', { status: 404, statusText: 'Not Found' }),
  '/asked': async ({ method = 'GET', headers, body }) => new Response(
    [
      threadId,
      method,
      new Headers(headers).get('accept'),
      await new Response(body).text()
    ].join(' ')
  ),
  '/broken': () => {
    throw new Error('render failed', { cause: { request() {} } });
  },
  '/exit': () => process.exit(7),
  '/stray': () => {
    setTimeout(() => { throw new Error('thrown beside a request'); });
    return gate.promise;
  },
  '/busy': () => {
    console.log('begun');
    for (;;);
  },
  // In small pieces: at a large one, V8 on Node 24 may end the whole process.
  '/heap': () => {
    for (let kept; ; ) kept = [kept];
  },
  '/verdict': () => {
    process.exitCode = 3;
    return new Response();
  },
  '/crash-late': () => {
    process.once('beforeExit', () => { throw new Error('thrown too late'); });
    return new Response();
  },
  '/talk': () => {
    console.warn('careful with %s', 'this');
    console.error(new Error('logged only'));
    return new Response();
  }
};
export const localFetch = async (url, init) =>
  (routes[url.split('?')[0]] ?? routes['/thread'])(init);
export const closePrerenderer = async () => {
  await closing?.();
  note('closed');
  setTimeout(() => note('written-late'), 50);
};
`;

  let entry: string;
  let pool: ReturnType<typeof createRenderPool>;
  let died: ReturnType<typeof vi.fn<() => void>>;

  function start(size: number) {
    died = vi.fn();
    pool = createRenderPool(entry, size, died);
  }
  beforeEach(() => {
    writeFileSync(join(root, 'index.mjs'), RENDERER);
    entry = pathToFileURL(join(root, 'index.mjs')).href;
  });
  // After a test that failed as well: what a thread still writes must not meet
  // its folder being removed.
  afterEach(async () => {
    vi.useRealTimers();
    await pool?.close().catch(() => {});
  });

  /** What Nitro asks for a route. */
  const route = (url: string) =>
    pool.localFetch(url, { headers: { 'x-nitro-prerender': url } });
  const text = async (url: string) => (await route(url)).text();

  it('answers what the renderer answers', async () => {
    start(2);

    const page = await route('/page');
    expect(page.headers.get('content-type')).toBe('text/html');
    expect(page.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    expect(await page.text()).toBe('<p>é</p>');

    const image = await route('/image');
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([
      0, 255, 128
    ]);

    const moved = await route('/moved');
    expect([moved.status, moved.headers.get('location')]).toEqual([
      308,
      '/page'
    ]);
    expect((await route('/empty')).status).toBe(204);

    const missing = await route('/missing');
    expect([missing.status, missing.statusText]).toEqual([404, 'Not Found']);
    pool.end();
  });

  it('renders on another thread while one is busy', async () => {
    start(2);

    const first = text('/slow?1');
    const meanwhile = [await text('/thread?1'), await text('/thread?2')];
    const second = text('/slow?2');
    // Both are busy now, so each of them gets one of these.
    await Promise.all([route('/open?1'), route('/open?2')]);

    expect(meanwhile).toEqual([await second, await second]);
    expect(await first).not.toBe(await second);

    // Asked again, a route goes to the thread that rendered it, free or not.
    expect(await text('/slow?1')).toBe(await first);
    expect(await text('/slow?2')).toBe(await second);
    pool.end();
  });

  it('draws a card where its page was rendered', async () => {
    start(2);

    const pages = await Promise.all([route('/page?1'), route('/page?2')]);
    const cards = pages.map((page) =>
      /o_(\d+)/.exec(page.headers.get('x-nitro-prerender')!)!
    );
    expect(new Set(cards.map(([, thread]) => thread)).size).toBe(2);
    for (const [name, thread] of cards)
      expect(await text(`/docs/_og/s/${name}.png`)).toBe(thread);
    pool.end();
  });

  it('renders what else a page registers on any thread', async () => {
    start(2);

    const page = await route('/page');
    const [, home] = /o_(\d+)/.exec(page.headers.get('x-nitro-prerender')!)!;
    const [first, next] = await Promise.all([
      text('/thread'),
      text('/thread?next')
    ]);
    expect(first).toBe(home);
    expect(next).not.toBe(home);
    pool.end();
  });

  it('fails only the route whose renderer threw', async () => {
    start(1);

    const other = text('/thread');
    await expect(route('/broken')).rejects.toThrow('render failed');
    expect(await other).not.toBe('');
    await pool.closePrerenderer();
    pool.end();
    expect(died).not.toHaveBeenCalled();
  });

  // Nitro logs a route that got no answer and goes on, so closing reports it.
  it.each([
    ['/exit', 'exit code 7'],
    ['/stray', 'thrown beside a request'],
    ['/never', 'it waited for something that never came']
  ])('fails the build when %s ended a thread', async (url, reason) => {
    start(2);

    const fatal = route(url);
    const other = text('/later');
    const message = `duxt: a prerender thread died (${reason}) while it rendered ${url}.`;
    await expect(fatal).rejects.toThrow(message);
    expect(died).toHaveBeenCalledOnce();

    // The other thread finishes what it began, and ends as well.
    expect(await other).toBe('done');
    await expect(pool.closePrerenderer()).rejects.toThrow(message);
    await vi.waitFor(() => expect(new Set(lines('ended')).size).toBe(2));
    expect(lines('written-late')).toHaveLength(1);
    // The build has its error by now.
    expect(() => pool.end()).not.toThrow();
  });

  it('ends every thread when a close hook failed', async () => {
    start(2);
    await route('/fails-to-close');
    await expect(pool.closePrerenderer()).rejects.toThrow('close failed');
    await vi.waitFor(() => expect(new Set(lines('ended')).size).toBe(2));
  });

  it('fails the build when a close hook never finishes', async () => {
    start(1);
    await route('/never-closed');
    await expect(pool.closePrerenderer()).rejects.toThrow(
      'duxt: a prerender thread died (it waited for something that never came).'
    );
  });

  // A page that is done must not make the thread wait for the next one.
  it('fails the build when a page beside others never finishes', async () => {
    start(1);
    const fatal = route('/never');
    expect(await text('/later')).toBe('done');
    await expect(fatal).rejects.toThrow('while it rendered /never.');
  });

  // As one renderer does, as long as the build has other work. Forty seconds
  // are fine for each page, however many wait like that.
  it('waits for a page that holds no thread', async () => {
    start(1);
    expect(await text('/unheld?1')).toBe('done');
    expect(await text('/unheld?2')).toBe('done');
    pool.end();
  });

  // `nuxt-link-checker` asks once Nitro has closed the renderers. What it hands
  // over, a `Headers` and a signal, cannot be sent to another thread.
  it('answers others too, and after its end', async () => {
    start(2);
    const ask = async (init?: RequestInit) => {
      const response = await pool.localFetch('/asked', {
        method: 'HEAD',
        headers: new Headers({ accept: 'text/html' }),
        signal: AbortSignal.timeout(60_000),
        ...init
      });
      return response.text();
    };

    await route('/thread');
    await pool.closePrerenderer();
    expect(await ask()).toMatch(/^\d+ HEAD text\/html $/);
    expect(
      await ask({ method: 'POST', body: new Blob(['a body']).stream() })
    ).toMatch(/^\d+ POST text\/html a body$/);
    // No `BodyInit`, but h3 reads a plain object as JSON.
    expect(await ask({ method: 'POST', body: { a: 1 } as never })).toMatch(
      /^\d+ POST text\/html {"a":1}$/
    );

    pool.end();
    await vi.waitFor(() => expect(lines('ended')).toHaveLength(2));
    const [late] = (await ask()).split(' ');
    expect([...lines('ended'), String(threadId)]).not.toContain(late);

    pool.end();
    await vi.waitFor(() => expect(lines('ended')).toContain(late));
  });

  it.each(['end', 'close'] as const)(
    'fails the build in its `%s` when a thread died after the last route',
    async (step) => {
      start(2);
      await route('/thread');
      await pool.closePrerenderer();

      await expect(route('/exit')).rejects.toThrow('exit code 7');
      await expect(async () => pool[step]()).rejects.toThrow('exit code 7');
    }
  );

  it('closes every renderer and lets it finish what it writes', async () => {
    start(3);
    await route('/thread');
    await pool.closePrerenderer();
    pool.end();

    expect(new Set(lines('closed')).size).toBe(3);
    await vi.waitFor(() => expect(lines('written-late')).toHaveLength(3));
  });

  // The next build may use the same folder from then on.
  it('is closed once nothing is written any more', async () => {
    start(2);
    // The first thread has most left to do.
    await route('/lingers');
    await pool.closePrerenderer();
    pool.end();
    await pool.close();

    expect(lines('written-late')).toHaveLength(2);
    expect(lines('lingered')).toHaveLength(1);
    expect(lines('ended')).toHaveLength(2);
  });

  it('stops a thread that a plugin never lets go of', async () => {
    const { exitCode } = process;
    onTestFinished(() => void (process.exitCode = exitCode));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    start(1);
    await route('/held');
    await pool.closePrerenderer();

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const closed = pool.close();
    vi.advanceTimersByTime(59_999);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(1);
    await closed;

    expect(logged.mock.calls.flat().map(String)).toEqual([
      expect.stringContaining(
        'a prerender thread was still at work a minute after its build'
      )
    ]);
    expect(process.exitCode).toBe(1);
  });

  // As in `duxt prerender assemble`, where the link check asks afterwards.
  it('runs the close hooks when there was nothing to render', async () => {
    start(3);
    await pool.closePrerenderer();
    expect(lines('closed')).toHaveLength(1);
    expect(lines('closed')).not.toContain(String(threadId));
    expect(lines('closed')).toContain(await text('/thread'));
    pool.end();

    await vi.waitFor(() => expect(lines('written-late')).toHaveLength(1));
  });

  /** A build of its own, which ends when nothing holds its process any more. */
  function script(steps: string) {
    const file = join(root, 'build.mjs');
    writeFileSync(
      file,
      `import { createRenderPool } from ${JSON.stringify(new URL('../build/prerender/render-pool.ts', import.meta.url).href)};
const pool = createRenderPool(${JSON.stringify(entry)}, 2, () => {});
${steps}`
    );
    return file;
  }
  const build = (steps: string, ...flags: string[]) =>
    spawnSync(process.execPath, [...flags, script(steps)], {
      encoding: 'utf8',
      timeout: 10_000
    });

  it('holds the process only while it owes an answer', () => {
    const { status, stdout, stderr } = build(
      `console.log(await (await pool.localFetch('/later')).text());`
    );
    expect([status, stdout], stderr).toEqual([0, 'done\n']);
  });

  // The limit of the command holds for each thread on its own.
  it('fails the build when a thread ran out of memory', () => {
    const { status, stderr } = build(
      `await pool.localFetch('/heap').catch(() => {});
await pool.closePrerenderer();`,
      '--max-old-space-size=64'
    );
    expect(status, stderr).toBe(1);
    expect(stderr).toContain(
      'Error: duxt: a prerender thread died (Worker terminated due to reaching memory limit: JS heap out of memory) while it rendered /heap.'
    );
  });

  // A job that is cancelled, while a thread gets to nothing else any more.
  it.each(['SIGINT', 'SIGTERM'] as const)(
    'ends at once on %s',
    async (signal) => {
      const child = spawn(process.execPath, [
        script(`pool.localFetch('/busy');`)
      ]);
      onTestFinished(() => void child.kill('SIGKILL'));
      await once(child.stdout, 'data');

      child.kill(signal);
      expect(await once(child, 'exit')).toEqual([null, signal]);
    }
  );

  // The build is done by the time a thread ends.
  it.each([
    ['a plugin set an exit code', '/verdict', 3, ''],
    ['the last task crashed', '/crash-late', 1, 'Error: thrown too late']
  ])('fails the command when %s', (_case, url, code, message) => {
    const { status, stderr } = build(
      `await pool.localFetch(${JSON.stringify(url)});
await pool.closePrerenderer();
pool.end();`
    );
    expect(status, stderr).toBe(code);
    expect(stderr).toContain(message);
  });

  it('logs on the console of the build', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    start(1);
    await route('/talk');

    expect(warn).toHaveBeenCalledWith('careful with this');
    expect(error.mock.calls[0]![0]).toMatch(/^Error: logged only\n\s+at /);
    pool.end();
  });
});

describe('a prerender', () => {
  const html = (body: string) =>
    `setHeader(event, 'content-type', 'text/html');\n  return \`${body}\`;`;
  const SITE: Record<string, string> = {
    'index.ts': html(
      '<a href="/page/1">1</a><a href="/page/2">2</a><a href="/moved">moved</a><a href="/missing">missing</a>'
    ),
    // A card is known to the renderer of its page alone, as in nuxt-og-image.
    'page/[id].ts': `const id = getRouterParam(event, 'id');
  appendFileSync(process.env.THREADS!, threadId + '\\n');
  (globalThis as any).cards = { ...(globalThis as any).cards, [id!]: 'card ' + id };
  setHeader(event, 'x-nitro-prerender', '/_og/s/o_' + id + '.png');
  ${html('<h1>${id}</h1>')}`,
    '_og/s/[card].ts': `const id = /o_(.*)\\.png/.exec(getRouterParam(event, 'card')!)![1];
  const card = (globalThis as any).cards?.[id];
  if (!card) throw createError({ statusCode: 404 });
  return Buffer.from(card);`,
    'moved.ts': `return sendRedirect(event, '/page/1', 301);`,
    'missing.ts': `throw createError({ statusCode: 404, statusMessage: 'Nothing here' });`,
    'exit.ts': `process.exit(7);`,
    'slow/[id].ts': `return new Promise((resolve) => setTimeout(resolve, 50, 'ok'));`,
    'status.ts': `return '$TEXT';`
  };

  interface Nitro {
    options: {
      output: { publicDir: string };
      prerender: { concurrency: number };
    };
    hooks: {
      hook: (name: string, handler: (argument: any) => unknown) => void;
    };
    close: () => Promise<void>;
  }

  /** The Nitro that Nuxt builds with, on a site of a few routes. */
  async function prerender(
    name: string,
    {
      text = `up in ${name}`,
      workers,
      routes = ['/'],
      failOnError = false,
      entryFileNames,
      compiled = () => {},
      done
    }: {
      /** What `/status` says. */
      text?: string;
      workers?: string;
      routes?: string[];
      failOnError?: boolean;
      entryFileNames?: string;
      /** Runs when the renderer is built and not imported yet. */
      compiled?: () => unknown;
      /** Runs when Nitro has written everything, with what it imported. */
      done?: (renderer: {
        localFetch: (url: string) => Promise<Response>;
      }) => unknown;
    } = {}
  ) {
    const dir = join(root, name);
    for (const [file, handler] of Object.entries(SITE)) {
      mkdirSync(dirname(join(dir, 'routes', file)), { recursive: true });
      writeFileSync(
        join(dir, 'routes', file),
        `import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';
export default eventHandler((event) => {
  ${handler.replace('$TEXT', text)}
});
`
      );
    }
    mkdirSync(join(dir, 'plugins'), { recursive: true });
    writeFileSync(
      join(dir, 'plugins/end.ts'),
      `import { appendFileSync } from 'node:fs';
import { threadId } from 'node:worker_threads';
export default defineNitroPlugin(() => {
  const note = (name) =>
    appendFileSync(${JSON.stringify(join(root, name))} + name, threadId + '\\n');
  if (!threadId) return;
  note('.started');
  process.on('exit', () => note('.ended'));
});`
    );
    vi.stubEnv('THREADS', join(root, `${name}.threads`));
    vi.stubEnv('DUXT_PRERENDER_WORKERS', workers);

    const { createNitro, prepare, prerender } = (await importNitropack({
      options: {
        rootDir: fileURLToPath(new URL('..', import.meta.url)),
        modulesDir: []
      }
    } as unknown as Nuxt)) as unknown as {
      createNitro: (config: object) => Promise<Nitro>;
      prepare: (nitro: Nitro) => Promise<void>;
      prerender: (nitro: Nitro) => Promise<void>;
    };
    const nitro = await createNitro({
      rootDir: dir,
      srcDir: dir,
      buildDir: join(dir, '.build'),
      preset: 'static',
      logLevel: 0,
      compatibilityDate: '2026-01-01',
      rollupConfig: { output: { entryFileNames } },
      prerender: { routes, crawlLinks: true, concurrency: 4, failOnError }
    });
    duxtParallelPrerender({}, {
      options: { dev: false },
      hook: (_name: string, handler: (nitro: Nitro) => void) => handler(nitro)
    } as unknown as Nuxt);

    const seen: string[] = [];
    const result = { nitro, seen, done: false, entry: () => '' };
    nitro.hooks.hook('prerender:init', ({ options, hooks }) => {
      // As `@nuxtjs/sitemap` finds it.
      result.entry = () =>
        join(
          options.output.serverDir,
          options.rollupConfig.output.entryFileNames
        );
      hooks.hook('compiled', compiled);
    });
    // A plugin may copy a route, and know it again in the next hook.
    const copies = new WeakMap<object, { route: string }>();
    nitro.hooks.hook('prerender:generate', (route) =>
      copies.set(route, structuredClone(route))
    );
    nitro.hooks.hook('prerender:route', (route) => {
      const path = copies.get(route)?.route;
      seen.push(route.error ? `${path} ${route.error.statusCode}` : `${path}`);
    });
    nitro.hooks.hook('prerender:done', async () => {
      result.done = true;
      if (!done) return;
      const entry = pathToFileURL(result.entry()).href;
      await done(await import(/* @vite-ignore */ entry));
    });

    await prepare(nitro);
    try {
      await prerender(nitro);
    } catch (error) {
      return { ...result, error: error as Error, files: {} };
    } finally {
      await nitro.close();
      // No thread outlives its build.
      expect(lines(`${name}.ended`).toSorted()).toEqual(
        lines(`${name}.started`).toSorted()
      );
    }
    const { publicDir } = nitro.options.output;
    const files = Object.fromEntries(
      readdirSync(publicDir, { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile())
        .map((file) => join(file.parentPath, file.name))
        .map((file) => [
          relative(publicDir, file).split(sep).join('/'),
          readFileSync(file, 'utf8')
        ])
        .toSorted(([one], [other]) => one!.localeCompare(other!))
    );
    return { ...result, files, error: undefined };
  }

  it('writes on several threads what one renderer writes', async () => {
    const one = await prerender('one');
    const pool = await prerender('pool', { workers: '2' });

    expect(Object.keys(one.files)).toEqual([
      '_og/s/o_1.png',
      '_og/s/o_2.png',
      'index.html',
      'moved/index.html',
      'page/1/index.html',
      'page/2/index.html'
    ]);
    expect(pool.files).toEqual(one.files);
    expect(pool.seen.toSorted()).toEqual(one.seen.toSorted());
    expect(pool.seen).toContain('/missing 404');
    expect(new Set(lines('one.threads'))).toEqual(new Set(['0']));
    const threads = new Set(lines('pool.threads'));
    expect(threads.size).toBe(2);
    // As many routes were open at once.
    expect(pool.nitro.options.prerender.concurrency).toBe(4);
    expect(new Set(lines('pool.ended'))).toEqual(threads);

    // `@nuxtjs/sitemap` imports the same file in a worker of its own.
    const sitemap = new Worker(
      `import { parentPort } from 'node:worker_threads';
const { localFetch } = await import(${JSON.stringify(pathToFileURL(pool.entry()).href)});
parentPort.postMessage(await (await localFetch('/status')).text());`,
      { eval: true }
    );
    expect(
      await new Promise((resolve, reject) =>
        sitemap.once('message', resolve).once('error', reject)
      )
    ).toBe('up in pool');
    await sitemap.terminate();
  });

  it('starts no thread that would never get a page', async () => {
    await prerender('few', { workers: '9', routes: ['/status'] });
    expect(lines('few.ended')).toHaveLength(4);
  });

  it('finds the renderer under the name a site gave it', async () => {
    const { files } = await prerender('named', {
      workers: '2',
      routes: ['/status'],
      entryFileNames: 'named.mjs'
    });
    expect(files).toEqual({ 'status/index.html': 'up in named' });
  });

  it('keeps two builds of one process apart', async () => {
    const options = { workers: '2', routes: ['/status'] };
    let inner: unknown;
    const { files } = await prerender('outer', {
      ...options,
      compiled: async () => {
        inner = (await prerender('inner', options)).files;
      }
    });
    expect(inner).toEqual({ 'status/index.html': 'up in inner' });
    expect(files).toEqual({ 'status/index.html': 'up in outer' });
  });

  // Node imports a file only once, and would give each of them the first pool.
  it('writes what each build in a folder renders', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const build = (text: string, route = '/status') =>
      prerender('again', { text, workers: '2', routes: [route] });

    for (const text of ['first', 'second', 'third'])
      expect((await build(text)).files).toEqual({ 'status/index.html': text });

    // Nor is anything left of one that a thread has failed.
    expect((await build('failed', '/exit')).error?.message).toContain(
      'a prerender thread died (exit code 7)'
    );
    expect((await build('last')).files).toEqual({
      'status/index.html': 'last'
    });
  });

  it.each([
    ['done', '/status'],
    ['failed', '/exit']
  ])('leaves nothing in the process once it %s', async (name, route) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { done } = await prerender(name, { workers: '2', routes: [route] });

    expect(done).toBe(name === 'done');
    expect(
      Object.getOwnPropertySymbols(globalThis).filter(({ description }) =>
        description?.startsWith('duxt.')
      )
    ).toEqual([]);
  });

  it('lets go of a build once it is closed', async () => {
    setFlagsFromString('--expose-gc');
    const collect = runInNewContext('gc') as () => void;
    const build = async () =>
      new WeakRef((await prerender('gone', { workers: '2' })).nitro);

    const nitro = await build();
    await vi.waitFor(() => {
      collect();
      // An assertion on the build itself would hold it.
      expect(!nitro.deref()).toBe(true);
    });
  });

  it('fails the build when a thread died, whatever the site tolerates', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const later = Array.from({ length: 40 }, (_, index) => `/slow/${index}`);
    const { error, done } = await prerender('dead', {
      workers: '2',
      routes: ['/exit', ...later]
    });

    expect(error?.message).toMatch(
      /^duxt: a prerender thread died \(exit code 7\) while it rendered \/exit[,.]/
    );
    expect(done).toBe(false);
    // Nitro logs each route that was open on the thread, and starts no other.
    expect(logged.mock.calls.length).toBeLessThanOrEqual(4);
  });

  // `nuxt-link-checker` asks in the same hook as the pool ends.
  it('fails the build when a thread died after the last route', async () => {
    const { error } = await prerender('late', {
      workers: '2',
      routes: ['/status'],
      done: ({ localFetch }) => localFetch('/exit').catch(() => {})
    });
    expect(error?.message).toBe(
      'duxt: a prerender thread died (exit code 7) while it rendered /exit.'
    );
  });

  it('fails the build for a failed route where one renderer does', async () => {
    const { error, seen } = await prerender('failed', {
      workers: '2',
      failOnError: true
    });

    expect(error?.message).toBe('Exiting due to prerender errors.');
    expect(seen).toContain('/missing 404');
  });
});

it.each<[string, { workers?: string; dev?: boolean }]>([
  ['by default', {}],
  ['with one thread', { workers: '1' }],
  ['on a dev server', { workers: '2', dev: true }]
])('keeps the one renderer %s', (_case, { workers, dev = false }) => {
  vi.stubEnv('DUXT_PRERENDER_WORKERS', workers);
  const hook = vi.fn();
  const nuxt = { options: { dev }, hook } as unknown as Nuxt;

  duxtParallelPrerender({}, nuxt);
  expect(hook).not.toHaveBeenCalled();
});

it.each(['0', 'four', '2.5', '-1'])('refuses %j threads', (workers) => {
  vi.stubEnv('DUXT_PRERENDER_WORKERS', workers);
  expect(() =>
    duxtParallelPrerender({}, {
      options: { dev: false },
      hook: vi.fn()
    } as unknown as Nuxt)
  ).toThrow(
    `DUXT_PRERENDER_WORKERS must be a whole number from 1, got "${workers}"`
  );
});
