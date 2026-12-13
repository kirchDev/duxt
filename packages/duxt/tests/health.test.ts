import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
  vi.stubGlobal('getQuery', (event: { query: object }) => event.query);
  vi.stubGlobal('getHeader', (event: { accept?: string }, name: string) =>
    name === 'accept' ? event.accept : undefined
  );
  vi.stubGlobal(
    'setHeader',
    (event: { headers: Headers }, name: string, value: string) =>
      event.headers.set(name, value)
  );
  vi.stubGlobal(
    'setResponseStatus',
    (event: { status: number }, status: number) => (event.status = status)
  );
});

afterEach(() => vi.unstubAllGlobals());

function request(method = 'GET', accept?: string, query = {}) {
  return { method, accept, query, headers: new Headers(), status: 200 };
}

it('answers liveness independently of dependencies and omits the body for HEAD', async () => {
  const { default: live } = await import('../server/health/live');
  const get = request();
  const head = request('HEAD');

  expect(await live(get as never)).toBe('OK');
  expect(await live(head as never)).toBe('');
  expect(get.status).toBe(200);
  expect(head.status).toBe(200);
  expect(get.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  expect(get.headers.get('cache-control')).toBe('no-store');
  expect([...head.headers]).toEqual([...get.headers]);
});

it.each([
  ['application/json', 'application/json'],
  ['application/health+json', 'application/health+json'],
  ['text/*;q=0.8, application/json;q=0.4', 'text/plain'],
  ['*/*;q=1, application/json;q=1', 'application/json'],
  ['text/plain;q=0, */*;q=1', 'application/health+json'],
  ['application/json;q=0, image/avif', 'text/plain']
])('negotiates liveness when Accept is %s', async (accept, type) => {
  const { default: live } = await import('../server/health/live');
  const get = request('GET', accept, { verbose: '' });

  const body = await live(get as never);
  expect(get.headers.get('content-type')?.split(';')[0]).toBe(type);
  expect(get.headers.get('vary')).toBe('Accept');
  expect(body).toEqual(
    type === 'text/plain' ? 'OK' : { status: 'pass', checks: {} }
  );
});

const read = vi.hoisted(() => vi.fn<(name: string) => Promise<unknown>>());
vi.mock('@nuxt/content/nitro', () => ({
  queryCollection: (_event: unknown, name: string) => ({
    first: () => read(name)
  })
}));

it('exposes dependency status through readiness and keeps private reasons in the log', async () => {
  const { default: ready } = await import('../server/health/ready');
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    read.mockResolvedValue(null);
    vi.stubGlobal('useAppConfig', () => ({}));
    vi.stubGlobal('useNitroApp', () => ({
      hooks: {
        callHook: (
          _name: string,
          register: (id: string, check: () => object) => void
        ) => {
          register('search', () => ({
            status: 'warn',
            reason: 'private service detail'
          }));
          register('storage', () => ({
            status: 'fail',
            reason: 'private storage detail'
          }));
        }
      }
    }));
    const get = request('GET', undefined, { verbose: '' });
    expect(await ready(get as never)).toBe(
      '[+] content\n[+] search warn\n[-] storage\nFAIL'
    );
    expect(get.status).toBe(503);
    expect(get.headers.get('cache-control')).toBe('no-store');
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('storage'),
      'private storage detail'
    );

    const head = request('HEAD', 'application/json');
    expect(await ready(head as never)).toBe('');
    expect(head.status).toBe(503);
    expect(head.headers.get('content-type')).toBe('application/json');
  } finally {
    log.mockRestore();
  }
});

it('reads distinct version collections in parallel and preserves Content work past the deadline', async () => {
  const { default: ready } = await import('../server/health/ready');
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers();
  try {
    let finishRestore!: () => void;
    const restore = new Promise<void>((resolve) => (finishRestore = resolve));
    read
      .mockClear()
      .mockImplementation((collection) =>
        collection === 'docs_v1' ? restore : Promise.resolve(null)
      );
    vi.stubGlobal('useAppConfig', () => ({
      duxt: {
        resolvedSources: [
          {
            collection: 'docs',
            prefix: '',
            isDefault: true,
            isDefaultLocale: true,
            version: 'v2'
          },
          {
            collection: 'docs_v1',
            prefix: '/v1',
            isDefaultLocale: true,
            version: 'v1'
          },
          {
            collection: 'docs_v1',
            prefix: '/old',
            isDefaultLocale: true,
            version: 'v1'
          },
          {
            collection: 'docs_fr',
            prefix: '',
            isDefaultLocale: false,
            version: 'v2'
          },
          { collection: 'partials', prefix: '/partials', isDefaultLocale: true }
        ]
      }
    }));
    let signal: AbortSignal | undefined;
    vi.stubGlobal('useNitroApp', () => ({
      hooks: {
        callHook: (
          _name: string,
          register: (
            id: string,
            check: (event: unknown, signal: AbortSignal) => Promise<object>
          ) => void
        ) => {
          register('external', (_event, currentSignal) => {
            signal = currentSignal;
            return new Promise(() => {});
          });
        }
      }
    }));
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    const get = { ...request('GET', 'application/json'), waitUntil };
    const response = ready(get as never);
    await vi.advanceTimersByTimeAsync(19_999);
    expect(read.mock.calls).toEqual([['docs'], ['docs_v1']]);
    expect(signal?.aborted).toBe(false);
    expect(waitUntil).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(1);
    expect(get.status).toBe(503);
    expect(signal?.aborted).toBe(true);
    expect(await response).toEqual({
      status: 'fail',
      checks: { content: [{ status: 'fail' }], external: [{ status: 'fail' }] }
    });

    finishRestore();
    await expect(waitUntil.mock.calls[0]?.[0]).resolves.toEqual([
      { status: 'fulfilled', value: null },
      { status: 'fulfilled', value: undefined }
    ]);
  } finally {
    vi.useRealTimers();
    log.mockRestore();
  }
});
