import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const PAGES = ['/', '/guide', '/v1/guide'];

/** Content's query, counting what is asked of the database. */
const all = vi.fn(async (_collection: string) =>
  PAGES.map((path) => ({ path }))
);
const first = vi.fn(async (_collection: string, path: string) =>
  PAGES.includes(path) ? { path } : null
);

let publishesPage: typeof import('../app/utils/published-page').publishesPage;

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('queryCollection', (collection: string) => {
    let wanted = '';
    const query = {
      path: (path: string) => {
        wanted = path;
        return query;
      },
      select: () => query,
      all: () => all(collection),
      first: () => first(collection, wanted)
    };
    return query;
  });
  ({ publishesPage } = await import('../app/utils/published-page'));
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('reads each collection once while prerendering', async () => {
  vi.stubEnv('PRERENDER', '1');

  expect(
    await Promise.all(
      ['/', '/guide', '/guide/', '/gone', '/v1'].map((path) =>
        publishesPage('docs', path)
      )
    )
  ).toEqual([true, true, true, false, false]);
  expect(await publishesPage('docs_v1', '/v1/guide')).toBe(true);
  expect(await publishesPage('docs', '/v1/guide')).toBe(true);

  expect(all.mock.calls).toEqual([['docs'], ['docs_v1']]);
  expect(first).not.toHaveBeenCalled();
});

it('reads again after a read that failed', async () => {
  vi.stubEnv('PRERENDER', '1');
  all.mockRejectedValueOnce(new Error('no database'));

  await expect(publishesPage('docs', '/guide')).rejects.toThrow('no database');
  expect(await publishesPage('docs', '/guide')).toBe(true);
});

it('asks a server for the one page every time', async () => {
  expect(await publishesPage('docs', '/guide')).toBe(true);
  expect(await publishesPage('docs', '/gone')).toBe(false);
  expect(await publishesPage('docs', '/guide')).toBe(true);

  expect(first.mock.calls).toEqual([
    ['docs', '/guide'],
    ['docs', '/gone'],
    ['docs', '/guide']
  ]);
  expect(all).not.toHaveBeenCalled();
});
