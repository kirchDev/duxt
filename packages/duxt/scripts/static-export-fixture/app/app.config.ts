/**
 * Two locales, two versions and a feed: what a static export has to carry
 * beside its pages. A plain object, so the script's type check reads this file
 * without Nuxt's globals.
 */
export default {
  duxt: {
    title: 'Static export fixture',
    locales: ['en-GB', 'de-DE'],
    sources: [
      {
        path: 'docs',
        version: 'v2',
        default: true,
        locales: ['en-GB', 'de', 'de-DE', 'fr-FR']
      },
      { path: 'docs-v1', version: 'v1' }
    ],
    feed: { path: '/news' }
  }
};
