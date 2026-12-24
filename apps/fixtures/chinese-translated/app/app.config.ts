export default defineAppConfig({
  duxt: {
    title: 'Translated fixture',
    locales: ['zh-CN', 'zh-TW', 'en-GB', 'de-DE'],
    feed: { path: '/' },
    sourceOptions: { defaultLocale: 'zh-CN' },
    sources: [
      {
        path: 'content',
        history: false,
        locales: ['zh-CN', 'zh-TW', 'en-GB', 'de-DE']
      }
    ]
  }
});
