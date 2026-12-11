import { expect, it } from 'vitest';
import duxtWorkerStartup from '../modules/worker-startup';

interface WorkerOptions {
  preset: string;
  dev?: boolean;
  static?: boolean;
  entry: string;
  virtual: Record<string, string>;
  _config: { entry?: string };
  rollupConfig?: { input: string };
}

function configure(entry: string, overrides: Partial<WorkerOptions> = {}) {
  const options: WorkerOptions = {
    preset: 'cloudflare-module',
    entry,
    virtual: {},
    _config: {},
    ...overrides
  };
  const nuxt = {
    hook(name: string, setup: (nitro: { options: WorkerOptions }) => void) {
      expect(name).toBe('nitro:init');
      setup({ options });
    }
  };
  duxtWorkerStartup(
    {},
    nuxt as unknown as Parameters<typeof duxtWorkerStartup>[1]
  );
  return options;
}

const moduleUrl = (source: string) =>
  `data:text/javascript,${encodeURIComponent(source)}`;

it.each(['fetch', 'scheduled', 'email', 'queue', 'tail', 'trace'])(
  'delegates %s and preserves the event, environment and context objects',
  async (event) => {
    const options = configure(
      moduleUrl(`export default { ${event}(...args) { return args; } }`)
    );
    const { default: worker } = (await import(
      moduleUrl(options.virtual[options.entry]!)
    )) as { default: Record<string, (...args: object[]) => Promise<object[]>> };
    const args = [{ event }, { binding: {} }, { waitUntil: () => {} }];
    const received = await worker[event]!(...args);

    expect(received).toHaveLength(args.length);
    for (const [index, arg] of args.entries())
      expect(received[index]).toBe(arg);
  }
);

it.each<[string, Partial<WorkerOptions>]>([
  ['another preset', { preset: 'node-server' }],
  ['development', { dev: true }],
  ['static output', { static: true }],
  ['a custom Nitro entry', { _config: { entry: './custom.mjs' } }],
  ['a custom Rollup input', { rollupConfig: { input: './custom.mjs' } }]
])('keeps the existing entry for %s', (_case, overrides) => {
  const entry = './entry.mjs';
  const virtual = { '#existing': 'export default {};' };
  const options = configure(entry, { virtual: { ...virtual }, ...overrides });

  expect(options.entry).toBe(entry);
  expect(options.virtual).toEqual(virtual);
});
