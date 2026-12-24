export default defineAppConfig({
  duxt: {
    title: 'Translated fixture',
    locales: ['zh-CN', 'zh-TW', 'en-GB'],
    sourceOptions: { defaultLocale: 'zh-CN' },
    sources: [
      { path: 'content', history: false, locales: ['zh-CN', 'zh-TW', 'en-GB'] }
    ]
  }
});
