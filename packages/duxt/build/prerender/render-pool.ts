import { SHARE_ENV, Worker } from 'node:worker_threads';

/** What Nitro imports from a finished prerenderer. */
export interface Prerenderer {
  localFetch: (url: string, init?: RequestInit) => Promise<Response>;
  closePrerenderer: () => Promise<void>;
}

interface Request {
  method?: string;
  headers: [string, string][];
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
  | ({ level?: undefined; id: number; error?: string } & Answer);

/** One thread. It holds the process only while it owes an answer. */
class Renderer {
  readonly #worker: Worker;
  readonly #pending = new Map<number, Pending>();
  #next = 0;
  #ended?: Error;

  constructor(entry: string, onDeath: () => void) {
    this.#worker = new Worker(new URL('./render-worker.mjs', import.meta.url), {
      workerData: { entry },
      env: SHARE_ENV
    });
    this.#worker.on('message', (message: Message) => {
      if (message.level) return console[message.level](message.text);
      const { id, error, ...answer } = message;
      const { resolve, reject } = this.#pending.get(id)!;
      this.#pending.delete(id);
      if (!this.#pending.size) this.#worker.unref();
      if (error === undefined) resolve(answer);
      else reject(new Error(error));
    });
    // After the listener, which takes a hold of the port again.
    this.#worker.unref();

    let cause: Error | undefined;
    this.#worker.on('error', (error) => {
      cause = error as Error;
    });
    this.#worker.on('exit', (code) => {
      if (this.#ended) {
        // Too late for the build to fail, not for the command. A plugin may
        // also have set the code itself.
        if (cause) console.error(cause);
        if (code) process.exitCode ||= code;
        return;
      }
      const pending = [...this.#pending.values()];
      const routes = pending.flatMap(({ url }) => url ?? []).join(', ');
      this.#ended = new Error(
        `duxt: a prerender thread died (${cause?.message ?? `exit code ${code}`})${routes && ` while it rendered ${routes}`}.`,
        { cause }
      );
      for (const { reject } of pending) reject(this.#ended);
      onDeath();
    });
  }

  get open() {
    return this.#pending.size;
  }

  /** Without a URL it runs the close hooks, as Nitro does after the last route. */
  ask(url?: string, init?: Request): Promise<Answer> {
    return new Promise((resolve, reject) => {
      if (this.#ended) return reject(this.#ended);
      const id = this.#next++;
      this.#worker.postMessage({ id, url, init });
      this.#worker.ref();
      this.#pending.set(id, { url, resolve, reject });
    });
  }

  /** The process waits for what the thread still writes, as it does without. */
  end() {
    if (this.#ended) throw this.#ended;
    this.#ended = new Error('duxt: this prerender thread has ended.');
    this.#worker.ref();
    this.#worker.postMessage({});
  }
}

/** A route, or the name of a social card, which is the same under every base URL. */
const subject = (route: string) =>
  route.includes('/_og/') ? route.slice(route.lastIndexOf('/') + 1) : route;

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
 * A thread that died fails the build in `closePrerenderer`. Nitro would only
 * log the routes it took along.
 *
 * @param entry The URL of the bundle Nitro built.
 * @param load Imports that bundle on this thread.
 * @param onDeath Called when a thread died.
 */
export function createRenderPool(
  entry: string,
  size: number,
  load: () => Promise<Prerenderer>,
  onDeath: () => void
): Prerenderer & { end: () => void } {
  let renderers: Renderer[] | undefined;
  let ended = false;
  const homes = new Map<string, Renderer>();

  return {
    async localFetch(url, init) {
      // A body may be a stream, which stays on the thread that made it.
      if (ended || init?.body) return (await load()).localFetch(url, init);

      renderers ??= Array.from(
        { length: size },
        () => new Renderer(entry, onDeath)
      );
      // Who rendered a page still has at hand what `nuxt-link-checker` asks
      // about it after the prerender.
      const renderer =
        homes.get(subject(url)) ??
        renderers.toSorted((one, other) => one.open - other.open)[0]!;
      homes.set(subject(url), renderer);
      const { body, ...answer } = await renderer.ask(url, {
        method: init?.method,
        headers: [...new Headers(init?.headers)]
      });
      const response = new Response(body, answer);

      // A social card's URL names its options by a hash that only the renderer
      // of its page holds, so the card has to come from there.
      const found = response.headers.get('x-nitro-prerender') ?? '';
      for (const route of found.split(','))
        if (route.includes('/_og/')) homes.set(subject(route.trim()), renderer);

      return response;
    },
    async closePrerenderer() {
      // Without a page to render, the plugins still start and end once.
      if (!renderers) return (await load()).closePrerenderer();

      const closed = await Promise.allSettled(
        renderers.map((renderer) => renderer.ask())
      );
      for (const result of closed)
        if (result.status === 'rejected') throw result.reason;
    },
    /** Nobody asks the threads any more. */
    end() {
      ended = true;
      for (const renderer of renderers ?? []) renderer.end();
    }
  };
}
