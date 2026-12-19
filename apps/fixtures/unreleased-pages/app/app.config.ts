export default defineAppConfig({
  duxt: {
    locales: ['en-GB', 'en-US', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT', 'pt-BR'],
    sources: [
      { path: 'released', version: 'v1', default: true, history: false },
      { path: 'upcoming', version: 'main', status: 'upcoming', history: false }
    ]
  }
});
