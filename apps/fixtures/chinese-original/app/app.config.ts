export default defineAppConfig({
  duxt: {
    title: 'Original fixture',
    locales: ['zh-CN', 'zh-TW'],
    landing: { headline: 'fixture.headline' },
    sourceOptions: { defaultLocale: 'zh-CN' },
    sources: [{ path: 'content', history: false, locales: ['zh-CN'] }]
  }
});
