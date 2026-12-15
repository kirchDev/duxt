import { expect, it, vi } from 'vitest';

it('composes the landing page around the live demos and linked highlights', async () => {
  vi.stubGlobal('defineAppConfig', (config: unknown) => config);
  try {
    const { default: config } = await import('../app/app.config.ts');
    const { landing } = config.duxt;
    expect(landing.demo.tabs.map(({ to }) => to)).toEqual([
      'https://demo.duxt.page/docs/v2.x/versions'
    ]);
    expect(landing.showcase.map(({ title }) => title['en-GB'])).toEqual([
      'Set up duxt',
      'Sources and versions',
      'Writing pages',
      'API reference',
      'Machine readers',
      'Deploy and checks',
      'Built with duxt'
    ]);
    const api = landing.showcase.find(
      ({ title }) => title['en-GB'] === 'API reference'
    );
    expect(api?.action?.to).toBe(
      'https://demo.duxt.page/openapi/demo/echoconsignment'
    );
    expect(landing.showcase.some(({ demo }) => demo.type === 'operation')).toBe(
      false
    );
    expect(landing).not.toHaveProperty('features');
    expect(landing.closing.action).toEqual(landing.actions[0]);
    for (const { items } of landing.highlightGroups) {
      expect(items.length).toBeGreaterThan(0);
      for (const { to } of items) expect(to).toMatch(/^\//);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
