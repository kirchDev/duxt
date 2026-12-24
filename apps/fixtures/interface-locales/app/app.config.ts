const translated = (name: string, locales: string[]) => ({
  path: `content/${name}`,
  slug: name,
  history: false,
  locales: [
    'en-GB',
    ...locales.map((locale) => ({
      locale,
      path: `content/${locale.replace(/^(?!zh)(..)-..$/, '$1')}`
    }))
  ]
});

export default defineAppConfig({
  duxt: {
    title: 'Locale fixture',
    version: 'v1.2.3',
    // A chosen font must reach neither the cards nor the scripts it cannot write.
    theme: {
      font: { body: 'inter', heading: 'geist' },
      code: 'github-default'
    },
    locales: [
      'en-GB',
      'ar',
      'he-IL',
      'ja-JP',
      'ko-KR',
      'zh-CN',
      'zh-TW',
      'th-TH',
      'hi-IN',
      'el-GR',
      'ru-RU',
      'vi-VN',
      'pl-PL',
      'eo',
      'ru-KZ',
      'uk-UA'
    ],
    announcements: [
      {
        id: 'fixture',
        placement: 'above-header',
        text: 'Read this first.',
        link: { to: '/docs', label: 'Open the docs' }
      }
    ],
    landing: {
      headline: {
        'en-GB': 'Read it in your language.',
        ar: 'اقرأه بلغتك.',
        'he-IL': 'קוראים בשפה שלכם.',
        'el-GR': 'Διαβάστε το στη γλώσσα σας.',
        'ru-RU': 'Читайте на своём языке.',
        'vi-VN': 'Đọc bằng ngôn ngữ của bạn.',
        'pl-PL': 'Źródła, które łączą się w całość.'
      },
      description: 'An English description, delivered to every language.',
      features: [
        {
          title: 'English card.',
          description: 'This card was never translated.',
          to: '/docs',
          icon: 'lucide:book-open-text'
        },
        {
          title: { 'en-GB': 'Reference', ar: 'المرجع', 'he-IL': 'עיון' },
          description: {
            'en-GB': 'Every endpoint.',
            ar: 'كل نقاط النهاية.',
            'he-IL': 'כל נקודות הקצה.'
          },
          to: '/openapi',
          icon: 'lucide:webhook'
        },
        // Written in one Chinese script and English, and in one script alone.
        {
          title: 'fixture.simplified',
          description: { 'zh-CN': '仅有简体说明' },
          to: '/docs',
          icon: 'lucide:languages'
        },
        {
          title: 'fixture.traditional',
          description: { 'zh-TW': '僅有繁體說明' },
          to: '/docs',
          icon: 'lucide:languages'
        }
      ]
    },
    posthog: { key: 'phc_fixture', region: 'eu', mode: 'consent' },
    legal: { imprint: '/docs', privacyPolicy: '/docs' },
    sourceOptions: { defaultLocale: 'en-GB', showRepo: false },
    sources: [
      translated('docs', [
        'ar',
        'he-IL',
        'ja-JP',
        'ko-KR',
        'zh-CN',
        'zh-TW',
        'th-TH',
        'hi-IN'
      ]),
      {
        path: 'demo/wiki',
        slug: 'wiki',
        name: 'Field guide',
        pageType: 'article',
        history: false
      },
      {
        path: 'demo/terraform/docs',
        slug: 'terraform',
        name: 'Terraform',
        flavor: 'tfplugindocs',
        history: false
      },
      {
        path: 'demo/none',
        content: false,
        generated: [
          {
            type: 'openapi',
            path: 'demo/v3.yaml',
            label: 'OpenAPI',
            slug: 'openapi'
          },
          {
            type: 'bruno',
            path: 'demo/collection',
            label: 'Bruno',
            slug: 'bruno',
            options: { tryIt: { baseUrl: '/' } }
          },
          {
            type: 'changelog',
            path: 'demo/CHANGELOG.md',
            label: 'Changelog',
            slug: 'changelog',
            navigation: 'sections'
          }
        ]
      }
    ]
  }
});
