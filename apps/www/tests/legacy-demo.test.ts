import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { legacyDemoRedirect } from '../server/utils/legacy-demo.ts';

describe('links to the old demo', () => {
  it.each([
    ['/demo', '/docs', 301],
    [
      '/de-DE/demo/v2.x/api/shipments?q=1',
      '/de-DE/v2.x/openapi/shipments?q=1',
      301
    ],
    ['/demo/v2.x/nesting/harbour', '/docs/v2.x/nesting/harbour/arrival', 301],
    ['/demo/collection/ping', '/bruno/ping', 301],
    ['/fr-FR/tf/guides', '/fr-FR/terraform/guides', 301],
    ['/demo/pipeline.svg', '/assets/pipeline.svg', 301],
    ['/de-DE/demo/v2.x/changelog/v0.5.0', '/de-DE/changelog/v0.5.0', 301],
    [
      '/demo/main/changelog/unknown?return=/guide?tab=go&src=legacy',
      '/changelog?return=/guide?tab=go&src=legacy',
      301
    ],
    ['/demo/v2.x/changelog/feed.json', '/v2.x/changelog/feed.json', 301],
    ['/demo/echo', '/echo', 308],
    [
      '/es-ES/demo/echo/consignments?reference=HB-1042',
      '/echo/consignments?reference=HB-1042',
      308
    ]
  ])('redirects %s directly to %s', (from, to, status) => {
    expect(legacyDemoRedirect(from)).toEqual({
      location: `https://demo.duxt.page${to}`,
      status
    });
  });

  it('lets the docs player fetch the recording after the legacy redirect', () => {
    expect(legacyDemoRedirect('/demo/terminal.cast')).toEqual({
      location: 'https://demo.duxt.page/assets/terminal.cast',
      status: 301
    });
    const publicDir = new URL('../../demo/public/', import.meta.url);
    expect(existsSync(new URL('assets/terminal.cast', publicDir))).toBe(true);
    const headersFile = new URL('_headers', publicDir);
    const headers = existsSync(headersFile)
      ? readFileSync(headersFile, 'utf8')
      : '';
    expect(headers).toMatch(
      /^\/assets\/terminal\.cast\n[ \t]+Access-Control-Allow-Origin: https:\/\/duxt\.app$/m
    );
  });

  it('leaves other docs paths alone', () => {
    expect(legacyDemoRedirect('/getting-started/installation')).toBeUndefined();
  });
});
