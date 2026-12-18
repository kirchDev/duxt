import type { Nuxt } from '@nuxt/schema';
import { afterEach, expect, it, vi } from 'vitest';
import { setupMermaid } from '../build/mermaid/setup';

vi.mock('nuxt/kit', () => ({ addTemplate: vi.fn() }));
vi.mock('../build/browser', () => ({ browserPath: () => null }));
vi.mock('../build/content/content-cache', () => ({
  readContentCache: vi.fn()
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('fails a Mermaid build without a browser in the deployment workflow', async () => {
  const hookOnce = vi.fn<(name: string, render: () => Promise<void>) => void>();
  const nuxt = { hooks: { hookOnce }, options: {} } as unknown as Nuxt;
  setupMermaid(nuxt, { build: true });
  const [name, render] = hookOnce.mock.calls[0]!;
  expect(name).toBe('app:resolve');

  vi.stubEnv('DUXT_MERMAID_REQUIRE_BROWSER', '1');
  await expect(render()).rejects.toThrow('Set DUXT_BROWSER to its executable');

  vi.stubEnv('DUXT_MERMAID_REQUIRE_BROWSER', undefined);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await expect(render()).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('Using client rendering.')
  );
});
