import { describe, expect, it, vi } from 'vitest';

const shared = { public: { i18n: { defaultLocale: 'en-GB' } } };

/** How often Nitro had to resolve a copy for one request. */
let copies = 0;

// As Nitro's own: the process's config without an event, and with one a copy
// that is made once and kept on that request's context.
vi.mock('nitropack/runtime', () => ({
  defineNitroPlugin: (plugin: unknown) => plugin,
  useRuntimeConfig: (event?: {
    context: { nitro: { runtimeConfig?: unknown } };
  }) => {
    if (!event) return shared;
    if (!event.context.nitro.runtimeConfig) {
      copies += 1;
      event.context.nitro.runtimeConfig = structuredClone(shared);
    }
    return event.context.nitro.runtimeConfig;
  }
}));

const { default: plugin } =
  await import('../modules/runtime/shared-runtime-config/plugin');

/** The `request` hook the plugin registers, called with a bare event. */
function requestHook() {
  let hook: ((event: unknown) => void) | undefined;
  (plugin as unknown as (app: unknown) => void)({
    hooks: {
      hook: (name: string, callback: (event: unknown) => void) => {
        if (name === 'request') hook = callback;
      }
    }
  });
  // `issuer` is the context of the request an internal one was sent from:
  // Nitro hands it over as `__unenv__` on the mocked Node request.
  return (
    path: string,
    context: Record<string, unknown> = {},
    issuer?: Record<string, unknown>
  ) => {
    const event = { path, context, node: { req: { __unenv__: issuer } } };
    hook!(event);
    return event.context as { nitro?: { runtimeConfig?: unknown } };
  };
}

describe('shared runtime config for Content queries', () => {
  it('hands an internal Content request the config the process resolved', () => {
    const run = requestHook();

    expect(run('/__nuxt_content/docs/query?v=1').nitro?.runtimeConfig).toBe(
      shared
    );
  });

  it('leaves every other request to Nitro', () => {
    const run = requestHook();

    expect(run('/getting-started').nitro).toBeUndefined();
  });

  it('hands an internal Content request on a Worker the config of the request that sent it', () => {
    const run = requestHook();
    const own = { public: { i18n: { defaultLocale: 'de-DE' } } };

    expect(
      run(
        '/__nuxt_content/docs/query',
        { cloudflare: { env: {} } },
        { cloudflare: { env: {} }, nitro: { errors: [], runtimeConfig: own } }
      ).nitro?.runtimeConfig
    ).toBe(own);
  });

  it('resolves one copy for a Worker request and every Content query it sends', () => {
    const run = requestHook();
    const sender: { nitro: { errors: unknown[]; runtimeConfig?: unknown } } = {
      nitro: { errors: [] }
    };
    copies = 0;

    const seen = ['docs', 'docs_de', 'docs_main'].map(
      (collection) =>
        run(
          `/__nuxt_content/${collection}/query`,
          { cloudflare: { env: {} } },
          { cloudflare: { env: {} }, ...sender }
        ).nitro?.runtimeConfig
    );

    expect(copies).toBe(1);
    expect(seen).toEqual([
      sender.nitro.runtimeConfig,
      sender.nitro.runtimeConfig,
      sender.nitro.runtimeConfig
    ]);
    // Resolved with the request's bindings, never the process's own.
    expect(sender.nitro.runtimeConfig).not.toBe(shared);
  });

  it('leaves a Content request that reaches a Worker from outside to Nitro', () => {
    const run = requestHook();

    expect(
      run(
        '/__nuxt_content/docs/query',
        { cloudflare: { env: {} } },
        { waitUntil: () => {}, _platform: { cloudflare: { env: {} } } }
      ).nitro?.runtimeConfig
    ).toBeUndefined();
  });

  it('never replaces a config a request already has', () => {
    const run = requestHook();
    const own = {};

    expect(
      run('/__nuxt_content/docs/query', {
        nitro: { errors: [], runtimeConfig: own }
      }).nitro?.runtimeConfig
    ).toBe(own);
  });
});
