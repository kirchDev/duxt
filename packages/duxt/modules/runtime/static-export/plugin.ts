import { appendResponseHeader, type H3Event } from 'h3';
import { defineNitroPlugin } from 'nitropack/runtime';
import { duxtMarkdownPaths } from '../../../server/utils/llms-pages';
import { duxtSources } from '../../../server/utils/mcp-docs';
import { duxtFeedItems } from '../../../server/utils/rss-pages';

declare module 'h3' {
  interface H3EventContext {
    duxtIsStaticFeedPermalink?: () => Promise<boolean>;
  }
}

/**
 * Runs in the prerenderer of a static export, and only there
 * (`modules/static-export.ts`).
 *
 * It marks each request, which is how the text exports know they are being
 * written to a file. It schedules every page's Markdown and the HTML pages
 * linked by the feed through Nitro's `x-nitro-prerender` response header.
 */
export default defineNitroPlugin((nitroApp) => {
  let listing:
    | Promise<{ paths: Set<string>; feedPaths: Set<string> }>
    | undefined;
  let listed: Set<string> | undefined;
  let scheduled = false;

  async function listPaths(event: H3Event) {
    const pending = (listing ??= Promise.all([
      duxtMarkdownPaths(event, duxtSources()),
      duxtFeedItems(event)
    ]).then(([markdown, feed]) => {
      const feedPaths = new Set(feed.map((item) => item.path));
      return { paths: new Set([...markdown, ...feedPaths]), feedPaths };
    }));
    try {
      return await pending;
    } catch (error) {
      if (listing === pending) listing = undefined;
      throw error;
    }
  }

  nitroApp.hooks.hook('request', (event) => {
    event.context.duxtStaticExport = true;
    const path = decoded(event.path.split('?')[0]!);
    event.context.duxtIsStaticFeedPermalink = async () =>
      (await listPaths(event)).feedPaths.has(path.replace(/\/+$/, '') || '/');

    if (scheduled || !listed) return;
    if (path.endsWith('.md') && listed.has(path)) scheduled = true;
  });

  // One answered page would do, but not every answer is read: a failed page
  // and a route another hook skips are not. So each rendered page repeats the
  // list until the prerenderer asks for one of the Markdown URLs.
  nitroApp.hooks.hook('render:response', async (response, { event }) => {
    if (scheduled || response.statusCode !== 200) return;
    if (!String(response.headers?.['content-type'] ?? '').includes('html'))
      return;

    // The navigation crawl can miss articles published only in a translation.
    listed = (await listPaths(event)).paths;
    if (!listed.size) return;

    appendResponseHeader(
      event,
      'x-nitro-prerender',
      [...listed].map((path) => encodeURIComponent(path)).join(', ')
    );
  });
});

function decoded(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}
