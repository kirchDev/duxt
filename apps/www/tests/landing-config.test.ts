import { expect, it, vi } from 'vitest';

it('keeps the feature grid and localized bands with same-site previews', async () => {
  vi.stubGlobal('defineAppConfig', (config: unknown) => config);
  try {
    const { default: config } = await import('../app/app.config.ts');
    const { landing } = config.duxt;
    expect(landing.demo.tabs.map(({ to }) => to)).toEqual([
      '/getting-started/installation'
    ]);
    expect(landing.showcase.map(({ title }) => title['en-GB'])).toEqual([
      'One line, and the folder is a site',
      'Several repositories, several versions, one list',
      'Reference from the artefacts you already ship',
      'A client that sends the real request',
      'Written for the model reading it too',
      'Tables and diagrams, right in your Markdown',
      'The same docs on a static host or a server',
      'Built with duxt'
    ]);
    const [setup, , reference, api, machine] = landing.showcase;
    expect(setup?.demo).toMatchObject({
      type: 'code',
      files: [{ name: 'nuxt.config.ts' }, { name: 'app/app.config.ts' }]
    });
    expect(reference?.demo).toMatchObject({
      type: 'code',
      files: [
        { name: 'openapi.yaml' },
        { name: 'list-widgets.bru' },
        { name: 'docs/resources/widget.md' }
      ]
    });
    expect(api?.action?.to).toBe(
      'https://demo.duxt.page/openapi/demo/echoconsignment'
    );
    expect(api?.demo).toMatchObject({
      type: 'operation',
      samples: { title: { 'en-GB': 'The same request, in your own language' } }
    });
    expect(machine?.demo).toMatchObject({ type: 'frame', to: '/llms.txt' });
    expect(landing.features.map(({ to }) => to)).toContain(
      '/sources/languages'
    );
    expect(
      landing.features.find(({ icon }) => icon === 'lucide:layers')?.to
    ).toBe('/sources/versions');
    for (const {
      title,
      action,
      badge,
      bullets,
      description,
      demo
    } of landing.showcase) {
      expect(Object.keys(title)).toEqual([
        'en-GB',
        'de-DE',
        'es-ES',
        'fr-FR',
        'pt-PT'
      ]);
      expect(Object.keys(action.label)).toEqual(Object.keys(title));
      if (demo.name !== 'LandingShowcaseStrip') expect(bullets).toHaveLength(3);
      for (const copy of [
        badge,
        description,
        ...(bullets ?? []).map(({ label }) => label)
      ]) {
        expect(Object.keys(copy ?? {})).toEqual(Object.keys(title));
      }
    }
    expect(landing).not.toHaveProperty('closing');
    const showcase = landing.showcase.find(
      ({ afterFeatures }) => afterFeatures
    );
    expect(showcase).toMatchObject({
      icon: 'lucide:panels-top-left',
      demo: { type: 'component', name: 'LandingShowcaseStrip' }
    });
    for (const { items } of landing.highlightGroups) {
      expect(items.length).toBeGreaterThan(0);
      for (const { to } of items) expect(to).toMatch(/^\//);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
