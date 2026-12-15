import { describe, expect, it } from 'vitest';
import { verifyDemo } from '../scripts/verify-demo.ts';

const origin = 'https://demo.duxt.page';
const html = () =>
  new Response('<html><main>Demo</main></html>', {
    headers: { 'content-type': 'text/html' }
  });
const echo = () =>
  Response.json({
    method: 'GET',
    path: '/echo/deploy-probe',
    query: { probe: 'cutover' }
  });

function demoHost(
  failure?: (path: string) => Response | undefined
): typeof fetch {
  return async (input, options) => {
    const url = new URL(String(input));
    expect(url.origin).toBe(origin);
    expect(options?.redirect).toBe('manual');
    return (
      failure?.(url.pathname) ??
      (url.pathname === '/echo/deploy-probe' ? echo() : html())
    );
  };
}

describe('the docs deployment cutover', () => {
  it('passes when the demo pages and echo respond on the new host', async () => {
    await expect(verifyDemo(origin, demoHost())).resolves.toBeUndefined();
  });

  it('stops if even one section still redirects elsewhere', async () => {
    const request = demoHost((path) =>
      path === '/wiki'
        ? Response.redirect('https://duxt.app/demo/wiki')
        : undefined
    );
    await expect(verifyDemo(origin, request)).rejects.toThrow('/wiki');
  });

  it('stops when the route has been attached to a Worker without the echo handler', async () => {
    const request = demoHost((path) =>
      path.startsWith('/echo') ? Response.json({}) : undefined
    );
    await expect(verifyDemo(origin, request)).rejects.toThrow(
      '/echo/deploy-probe'
    );
  });
});
