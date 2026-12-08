const MINUTE = 60;
const DAY = 86_400;

/** duxt's own embeds, `::youtube` and `::vimeo`. They ask where the video is. */
export const duxtConsentVideos: DuxtConsentService[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    purpose: 'media',
    provider: 'Google Ireland Limited, Google LLC (USA)',
    description: 'duxt.consent.youtube',
    // The player runs on youtube-nocookie.com, which sets no cookie.
    cookies: [
      { name: 'yt-*', type: 'storage', lifetime: 'unlimited' },
      { name: 'ytidb::*', type: 'storage', lifetime: 'unlimited' }
    ],
    inPlace: true
  },
  {
    id: 'vimeo',
    name: 'Vimeo',
    purpose: 'media',
    provider: 'Vimeo.com, Inc. (USA)',
    description: 'duxt.consent.vimeo',
    // With `dnt`, what is left is Cloudflare's protection against bots.
    cookies: [
      { name: '__cf_bm', type: 'cookie', lifetime: 30 * MINUTE },
      { name: '_cfuvid', type: 'cookie', lifetime: 'session' },
      { name: '__cf_ob', type: 'cookie', lifetime: 'session' },
      { name: 'cf_clearance', type: 'cookie', lifetime: 365 * DAY }
    ],
    inPlace: true
  }
];
