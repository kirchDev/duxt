import { expect, it, vi } from 'vitest';

it('keeps the feature grid and localized bands with same-site previews', async () => {
  vi.stubGlobal('defineAppConfig', (config: unknown) => config);
  try {
    const { default: config } = await import('../app/app.config.ts');
    const { landing } = config.duxt;
    expect(landing.demo.tabs.map(({ to }) => to)).toEqual([
      '/getting-started/installation',
      '/sources/versions'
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
    expect(api?.demo).toMatchObject({
      type: 'operation',
      samples: { title: { 'en-GB': 'The same request, in your own language' } }
    });
    expect(
      landing.showcase.find(({ title }) => title['en-GB'] === 'Machine readers')
        ?.demo
    ).toMatchObject({
      type: 'code',
      files: [{ name: 'llms.txt' }, { name: 'MCP' }]
    });
    expect(landing.features.map(({ to }) => to)).toContain(
      '/sources/languages'
    );
    expect(
      landing.features.find(({ icon }) => icon === 'lucide:layers')?.to
    ).toBe('/sources/versions');
    for (const { title, action } of landing.showcase) {
      expect(Object.keys(title)).toEqual([
        'en-GB',
        'de-DE',
        'es-ES',
        'fr-FR',
        'pt-PT'
      ]);
      expect(Object.keys(action.label)).toEqual(Object.keys(title));
    }
    expect(landing.closing.action).toEqual(landing.actions[0]);
    for (const { items } of landing.highlightGroups) {
      expect(items.length).toBeGreaterThan(0);
      for (const { to } of items) expect(to).toMatch(/^\//);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
