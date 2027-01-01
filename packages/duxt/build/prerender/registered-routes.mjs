import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { threadId } from 'node:worker_threads';
import receipts from './registered-routes.json' with { type: 'json' };

/**
 * A Nitro plugin that records the routes the pages of a shard register, also
 * in a request a page makes on its way. Nitro's crawl sees none of those.
 *
 * `build.ts` puts a copy into the build, and in a JSON file where the receipts
 * go. Each renderer of `DUXT_PRERENDER_WORKERS` writes one of its own. It signs
 * up when it starts, so that one without a receipt does not pass for one whose
 * pages register nothing.
 *
 * `duxt-build.yml` takes this file as the sign that a layer can render a shard
 * on several threads. Callers pin that workflow, so the file keeps its name.
 */
export default function (nitro) {
  const routes = new Set();
  mkdirSync(receipts, { recursive: true });
  appendFileSync(join(receipts, 'renderers'), `${threadId}\n`);
  nitro.hooks.hook('afterResponse', (event) => {
    const header = event.node.res.getHeader('x-nitro-prerender');
    const type = String(event.node.res.getHeader('content-type'));
    if (!header || !type.includes('html') || event.node.res.statusCode !== 200)
      return;
    for (const route of String(header).split(',')) routes.add(route.trim());
  });
  nitro.hooks.hook('close', () => {
    writeFileSync(
      join(receipts, `${threadId}.json`),
      JSON.stringify([...routes])
    );
  });
}
