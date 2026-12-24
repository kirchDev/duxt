/** What the site wrote itself, it wrote in the language of its original. */
export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: 'zh-CN',
  messages: { 'zh-CN': { fixture: { headline: 'Written once' } } }
}));
