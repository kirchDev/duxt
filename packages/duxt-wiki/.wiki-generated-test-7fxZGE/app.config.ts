export default defineAppConfig({
  duxt: {
    title: 'Wiki test',
    sourceOptions: { defaultLocale: 'en-GB' },
    sources: [
      { path: 'docs', slug: 'wiki', pageType: 'article', history: false },
      {
        path: 'demo',
        slug: 'demo',
        history: false,
        generated: [
          { type: 'openapi', path: 'api.json', label: 'API', slug: 'api' }
        ]
      }
    ]
  }
});
