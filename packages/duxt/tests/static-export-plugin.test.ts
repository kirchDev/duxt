import { beforeEach, expect, it, vi } from 'vitest';

type Hook = (...args: never[]) => unknown;

const listing = vi.hoisted(() => ({
  paths: [] as string[],
  calls: 0,
  fail: false
}));
const appended = vi.hoisted(() => [] as { name: string; value: string }[]);

vi.mock('nitropack/runtime', () => ({
  defineNitroPlugin: (plugin: unknown) => plugin
}));
vi.mock('h3', () => ({
  appendResponseHeader: (_event: unknown, name: string, value: string) =>
    appended.push({ name, value })
}));
vi.mock('../server/utils/mcp-docs', () => ({ duxtSources: () => [] }));
vi.mock('../server/utils/llms-pages', () => ({
  duxtMarkdownPaths: async () => {
    listing.calls += 1;
    if (listing.fail) throw new Error('database gone');
    return listing.paths;
  }
}));

const { default: plugin } =
  await import('../modules/runtime/static-export/plugin');

let hooks: Record<string, Hook>;
const html = { statusCode: 200, headers: { 'content-type': 'text/html' } };

/** One request through both hooks, as the renderer answers a page. */
async function render(path: string, response: object = html) {
  const event = { path, context: {} as Record<string, unknown> };
  hooks.request!(event as never);
  await hooks['render:response']!(response as never, { event } as never);
  return event;
}

beforeEach(() => {
  hooks = {};
  appended.length = 0;
  listing.paths = ['/guide.md', '/de-DE/über uns.md'];
  listing.calls = 0;
  listing.fail = false;
  (plugin as unknown as (nitro: object) => void)({
    hooks: {
      hook: (name: string, callback: Hook) => {
        hooks[name] = callback;
      }
    }
  });
});

it('marks every request of the prerender as a static export', async () => {
  const event = { path: '/llms.txt', context: {} as Record<string, unknown> };
  hooks.request!(event as never);

  expect(event.context.duxtStaticExport).toBe(true);
});

it('hands the Markdown URLs to the prerenderer on a rendered page', async () => {
  await render('/');

  expect(appended).toEqual([
    {
      name: 'x-nitro-prerender',
      value: '%2Fguide.md, %2Fde-DE%2F%C3%BCber%20uns.md'
    }
  ]);
});

it.each([
  ['a failed page', { ...html, statusCode: 404 }],
  [
    'a payload',
    { statusCode: 200, headers: { 'content-type': 'application/json' } }
  ]
])(
  'says nothing on %s, which the prerenderer does not read',
  async (_, response) => {
    await render('/guide', response);

    expect(appended).toEqual([]);
  }
);

it('repeats itself until the prerenderer asks for one of the URLs', async () => {
  await render('/');
  await render('/guide');
  expect(appended).toHaveLength(2);

  // Not ours: a route the site scheduled itself proves nothing.
  hooks.request!({ path: '/other.md', context: {} } as never);
  await render('/install');
  expect(appended).toHaveLength(3);

  hooks.request!({
    path: '/de-DE/%C3%BCber%20uns.md',
    context: {}
  } as never);
  await render('/late');
  expect(appended).toHaveLength(3);
  expect(listing.calls).toBe(1);
});

it('asks again after a failed listing, and fails the page that asked', async () => {
  listing.fail = true;
  await expect(render('/')).rejects.toThrow('database gone');

  listing.fail = false;
  await render('/guide');
  expect(appended).toHaveLength(1);
  expect(listing.calls).toBe(2);
});

it('announces nothing for a site without Markdown pages', async () => {
  listing.paths = [];
  await render('/');

  expect(appended).toEqual([]);
});
