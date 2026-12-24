/**
 * Each Chinese script falls back to a language that falls back to the other
 * script, and every message is missing on the way.
 */
export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: {
    'zh-TW': ['pl-PL'],
    'pl-PL': ['zh-CN'],
    'zh-CN': ['vi-VN'],
    'vi-VN': ['zh-TW'],
    default: ['en-GB']
  },
  messages: {
    'en-GB': {
      fixture: {
        simplified: 'English for Traditional',
        traditional: 'English for Simplified'
      }
    },
    'zh-CN': { fixture: { simplified: '简体界面' } },
    'zh-TW': { fixture: { traditional: '繁體介面' } }
  }
}));
