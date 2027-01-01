import { SHARE_ENV, Worker } from 'node:worker_threads';

/** What Nitro imports from a finished prerenderer. */
interface Prerenderer {
  localFetch: (url: string, init?: RequestInit) => Promise<Response>;
  closePrerenderer: () => Promise<void>;
}

interface Request {
  method?: string;
  headers: [string, string][];
  body?: ArrayBuffer | null;
}

interface Answer {
  body?: ArrayBuffer | null;
  status?: number;
  statusText?: string;
  headers?: [string, string][];
}

interface Pending {
  url?: string;
  resolve: (answer: Answer) => void;
  reject: (error: Error) => void;
}

type Message =
  | { level: 'debug' | 'info' | 'log' | 'warn' | 'error'; text: string }
  | ({ level?: undefined; id?: number; error?: string } & Answer);

/** One thread. It holds the process only while it owes an answer. */
class Renderer {
  readonly #worker: Worker;
  readonly #pending = new Map<number, Pending>();
  readonly #exit: Promise<void>;
  #next = 0;
  #ending = false;
  #cause?: Error;
  #death?: Error;

  constructor(entry: string, onDeath: () => void) {
    this.#worker = new Worker(new URL('./render-worker.mjs', import.meta.url), {
      workerData: { entry },
      env: SHARE_ENV
    });
    this.#exit = new Promise((resolve) => {
      this.#worker.once('exit', () => resolve());
    });
    this.#worker.on('message', (message: Message) => {
      if (message.level) return console[message.level](message.text);
      const { id, error, ...answer } = message;
      // Why the thread ends itself now.
      if (id === undefined) {
        this.#cause = new Error(error);
        return;
      }
      const { resolve, reject } = this.#pending.get(id)!;
      this.#pending.delete(id);
      if (!this.#pending.size) this.#worker.unref();
      if (error === undefined) resolve(answer);
      else reject(new Error(error));
    });
    // After the listener, which takes a hold of the port again.
    this.#worker.unref();

    this.#worker.on('error', (error) => {
      this.#cause = error as Error;
    });
    this.#worker.on('exit', (code) => {
      const cause = this.#cause;
      if (this.#ending) {
        // Too late for the build to fail, not for the command. A plugin may
        // also have set the code itself.
        if (cause) console.error(cause);
        if (code) process.exitCode ||= code;
        return;
      }
      const pending = [...this.#pending.values()];
      const routes = pending.flatMap(({ url }) => url ?? []).join(', ');
      this.#death = new Error(
        `duxt: a prerender thread died (${cause?.message ?? `exit code ${code}`})${routes && ` while it rendered ${routes}`}.`,
        { cause }
      );
      for (const { reject } of pending) reject(this.#death);
      onDeath();
    });
  }

  get open() {
    return this.#pending.size;
  }

  /** Without a URL it runs the close hooks, as Nitro does after the last route. */
  ask(url?: string, init?: Request): Promise<Answer> {
    return new Promise((resolve, reject) => {
      if (this.#death) return reject(this.#death);
      const id = this.#next++;
      this.#worker.postMessage({ id, url, init });
      this.#worker.ref();
      this.#pending.set(id, { url, resolve, reject });
    });
  }

  /**
   * The process waits for what the thread still writes, as it does without.
   *
   * @returns Why the thread died, if it did.
   */
  end() {
    if (this.#death) return this.#death;
    this.#ending = true;
    this.#worker.ref();
    this.#worker.postMessage({});
  }

  /**
   * Resolves when the thread is gone, once it was told to end. What a plugin
   * left on it may never come to an end, so the thread is stopped after a minute.
   */
  async gone() {
    const limit = setTimeout(() => {
      this.#cause = new Error(
        'duxt: a prerender thread was still at work a minute after its build and was stopped. In its `close` hook, a Nitro plugin has to end its timers and return the promise of what it still does.'
      );
      void this.#worker.terminate();
    }, 60_000);
    await this.#exit;
    clearTimeout(limit);
  }
}

/** What h3 would read from a body. No thread can read the stream of another. */
const bytes = (body: BodyInit) =>
  new Response(
    body.constructor === Object ? JSON.stringify(body) : body
  ).arrayBuffer();

/**
 * Nitro's prerenderer on several threads.
 *
 * Rendering a page is CPU work, and Nitro does all of it on one thread however
 * high its concurrency is. Each worker here imports the same finished bundle
 * and gets its share of the routes Nitro has open, so a site renders as many
 * pages at once as before. The crawl, the hooks and the files stay on the main
 * thread: what is written, and which route fails the build, is decided where
 * it always was.
 *
 * The main thread never imports the bundle. Node keeps a module for as long as
 * its thread lives, so a second build in the same folder would get the pages of
 * the first.
 *
 * A thread that died fails the build in `closePrerenderer`. Nitro would only
 * log the routes it took along.
 *
 * @param entry The URL of the bundle Nitro built.
 * @param onDeath Called when a thread died.
 */
export function createRenderPool(
  entry: string,
  size: number,
  onDeath: () => void
): Prerenderer & { end: () => void; close: () => Promise<void> } {
  let renderers: Renderer[] | undefined;
  const homes = new Map<string, Renderer>();
  /** Until they are gone, so also those that were told to end. */
  const running = new Set<Renderer>();

  function start() {
    const renderer = new Renderer(entry, onDeath);
    running.add(renderer);
    return renderer;
  }

  /** Ends every thread and returns why one died, if one did. */
  function release() {
    const deaths = renderers?.map((renderer) => renderer.end());
    // Node never forgets a module, and the one Nitro imported holds this pool.
    renderers = undefined;
    homes.clear();
    onDeath = () => {};
    return deaths?.find(Boolean);
  }

  return {
    async localFetch(url, init) {
      const body = init?.body ? await bytes(init.body) : undefined;

      renderers ??= Array.from({ length: size }, start);
      // Who rendered a page still has at hand what `nuxt-link-checker` asks
      // about it after the prerender.
      const renderer =
        homes.get(url) ??
        renderers.toSorted((one, other) => one.open - other.open)[0]!;
      homes.set(url, renderer);
      const { body: content, ...answer } = await renderer.ask(url, {
        method: init?.method,
        headers: [...new Headers(init?.headers)],
        body
      });
      const response = new Response(content, answer);

      // A social card's URL names its options by a hash that only the renderer
      // of its page holds, so the card has to come from there.
      const found = response.headers.get('x-nitro-prerender') ?? '';
      for (const route of found.split(','))
        if (route.includes('/_og/')) homes.set(route.trim(), renderer);

      return response;
    },
    async closePrerenderer() {
      // Without a page to render, the plugins still start and end once.
      renderers ??= [start()];
      const closed = await Promise.allSettled(
        renderers.map((renderer) => renderer.ask())
      );
      for (const result of closed)
        if (result.status === 'rejected') {
          // Nitro stops here, and nobody else ends the others.
          release();
          throw result.reason;
        }
    },
    /** The last one has asked. Whoever still does starts new threads. */
    end() {
      const death = release();
      if (death) throw death;
    },
    /** Ends them, and waits until nothing of theirs is written any more. */
    async close() {
      const death = release();
      await Promise.all(
        Array.from(running, async (renderer) => {
          await renderer.gone();
          running.delete(renderer);
        })
      );
      if (death) throw death;
    }
  };
}
