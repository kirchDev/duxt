import type { DuxtDirection } from './direction';

/**
 * What the social card takes from the site's branding: the wordmark for the
 * card's ground, the brand colour and the ground itself
 * (`OgImage/Duxt.satori.vue`). The landing page and every content page spread
 * it into their `defineOgImage` call, so the two cards cannot drift apart.
 *
 * A dark card takes `logo.srcDark` where there is one, as the header does in
 * dark mode; a light card takes `logo.src`.
 */
export function duxtOgBrand(config: Pick<DuxtConfig, 'logo' | 'ogImage'>): {
  logo: string;
  accent: string;
  theme: 'dark' | 'light';
} {
  const theme = config.ogImage?.theme === 'light' ? 'light' : 'dark';
  const logo =
    (theme === 'dark' ? config.logo?.srcDark : undefined) ??
    config.logo?.src ??
    '';
  return { logo, accent: config.ogImage?.accent ?? '', theme };
}

/**
 * The direction of the interface a card belongs to, for its `defineOgImage`.
 *
 * Only named where it is right-to-left. The options are the card's address and
 * its cache key, so every other card keeps the ones it had, and the same title
 * in both directions is two cards.
 */
export function duxtOgDirection(direction: DuxtDirection): { dir?: 'rtl' } {
  return direction === 'rtl' ? { dir: 'rtl' } : {};
}

/**
 * Arabic and Hebrew vowel signs: `U+0610`–`U+061A`, `U+064B`–`U+065F`, `U+0670`,
 * `U+06D6`–`U+06ED` and the Hebrew points.
 */
const VOWEL_SIGNS =
  /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e8\u06ea-\u06ed]/g;

/**
 * A text as a card can draw it: letters whole, Arabic and Hebrew without vowel
 * signs.
 *
 * satori puts an attached sign on the wrong side of the line it belongs to.
 * Both languages are written without these signs in everyday text, so a card
 * reads the way a headline does.
 */
export const duxtOgText = (text: string) =>
  text.normalize('NFC').replace(VOWEL_SIGNS, '');

/** Letters twice as wide as a Latin one: Chinese, Japanese and Korean. */
const WIDE =
  /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/g;

/** How much room a text takes on a card, in Latin letters. */
export const duxtOgWidth = (text: string) =>
  text.length + (text.match(WIDE)?.length ?? 0);

/**
 * A description cut to what fits on a card, after a whole word.
 *
 * A language written without spaces has no last space to cut at. Its words come
 * from `Intl.Segmenter`, which knows where a Thai or a Japanese one ends.
 */
export function duxtOgSummary(value: string, limit = 140): string {
  const text = value.trim();
  if (duxtOgWidth(text) <= limit) return text;

  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  if (duxtOgWidth(cut) === cut.length && space > limit / 2)
    return `${cut.slice(0, space).replace(/[\s,.;:]+$/, '')}…`;

  let kept = '';
  for (const { segment } of new Intl.Segmenter(undefined, {
    granularity: 'word'
  }).segment(text)) {
    if (duxtOgWidth(kept + segment) > limit) break;
    kept += segment;
  }

  return `${kept.replace(/[\s\p{P}]+$/u, '')}…`;
}
