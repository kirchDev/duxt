import { format } from 'node:util';
import { parentPort, workerData } from 'node:worker_threads';

/**
 * One renderer of `render-pool.ts`: Nitro's prerenderer, asked over a port.
 *
 * JavaScript on purpose. Node starts this file itself, and it strips no types
 * from a file inside `node_modules`.
 */

// The command line labels and counts what its own console is given, and it
// wraps the console of the main thread alone. So these are said over there.
for (const level of ['debug', 'info', 'log', 'warn', 'error'])
  console[level] = (...args) =>
    parentPort.postMessage({ level, text: format(...args) });

const { localFetch, closePrerenderer } = await import(workerData.entry);

let open = 0;
let idleSeconds = 0;
let ended = false;

parentPort.on('message', async ({ id, url, init }) => {
  // While an answer is open, only the work on it holds the thread.
  parentPort.unref();
  // Nothing is asked after this, so the thread ends with its last task: whatever
  // a plugin still writes in the background gets written.
  if (id === undefined) {
    ended = true;
    return;
  }

  open++;
  idleSeconds = 0;
  try {
    if (!url) {
      await closePrerenderer();
      return parentPort.postMessage({ id });
    }
    const response = await localFetch(url, init);
    // A 204 has none, and the other side may not make a `Response` of one.
    const body = response.body && (await response.arrayBuffer());
    parentPort.postMessage(
      {
        id,
        body,
        status: response.status,
        statusText: response.statusText,
        headers: [...response.headers]
      },
      body ? [body] : []
    );
  } catch (error) {
    // As text, which can always be sent. An error caused by something that holds
    // a function cannot, and would take every open route of this thread with it.
    parentPort.postMessage({ id, error: String(error?.stack ?? error) });
  } finally {
    idleSeconds = 0;
    if (!--open && !ended) parentPort.ref();
  }
});

// Nothing on this thread works on its open answers any more. Without threads
// Node would end the process after the other pages, and here the build would
// wait for good. What a page waits for may hold no thread, so it gets a minute.
process.on('beforeExit', () => {
  if (ended) return;
  if (++idleSeconds > 60) {
    parentPort.postMessage({
      error: 'it waited for something that never came'
    });
    process.exit(13);
  }
  setTimeout(() => {}, 1000);
});
