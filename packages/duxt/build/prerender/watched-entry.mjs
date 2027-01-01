import { isMainThread } from 'node:worker_threads';
import * as renderer from './index.mjs';

/**
 * What Nitro imports instead of its prerenderer. `unfinished-build.ts` puts a
 * copy beside that bundle, with the URL of the bundle in it.
 *
 * Node ends a process that has nothing left to do, even while Nitro still waits
 * for a page or a `close` hook. The Nuxt command then exits with 0, although
 * that page is missing and whatever would have come after it.
 *
 * So the process is watched, but only while something is open. A build that is
 * done or that failed leaves nothing behind, and its program goes on as it
 * likes.
 */

/** What Nitro waits for, with the page if it is one. */
const open = new Map();
let idle = false;

const onIdle = () => {
  idle = true;
  // Only runs if the process found something to do after all.
  setImmediate(() => {
    idle = false;
  }).unref();
};
const onExit = () => {
  // Otherwise somebody ended it on purpose.
  if (!idle) return;
  const pages = [...open.values()].filter(Boolean).join(', ');
  console.error(
    `duxt: the build ended before it was done: it waited for something that never came${pages && ` while it rendered ${pages}`}.`
  );
  process.exitCode ||= 1;
};

function watch(answer, page) {
  if (!open.size) process.on('beforeExit', onIdle).on('exit', onExit);
  open.set(answer, page);
  const close = () => {
    open.delete(answer);
    if (!open.size) process.off('beforeExit', onIdle).off('exit', onExit);
  };
  answer.then(close, close);
  return answer;
}

/** All that reads a body. Nitro itself takes `arrayBuffer()`. */
const readers = ['arrayBuffer', 'blob', 'bytes', 'formData', 'json', 'text'];

async function fetchPage(url, init) {
  const response = await watch(renderer.localFetch(url, init), url);
  // A page that streams is answered before it is complete.
  for (const name of readers) {
    const read = response[name];
    if (read) response[name] = () => watch(read.call(response), url);
  }
  return response;
}

// A thread ends without the process, as the one `@nuxtjs/sitemap` starts.
export const localFetch = isMainThread ? fetchPage : renderer.localFetch;
export const closePrerenderer = isMainThread
  ? () => watch(renderer.closePrerenderer())
  : renderer.closePrerenderer;
