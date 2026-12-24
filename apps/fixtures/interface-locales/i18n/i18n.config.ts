/**
 * Each Chinese script falls back to a language that falls back to the other
 * script, and every message is missing on the way. The Russian of Kazakhstan
 * reads the strings duxt ships for Russia.
 */
export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: {
    'zh-TW': ['pl-PL'],
    'pl-PL': ['zh-CN'],
    'zh-CN': ['vi-VN'],
    'vi-VN': ['zh-TW'],
    'ru-KZ': ['ru-RU'],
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
