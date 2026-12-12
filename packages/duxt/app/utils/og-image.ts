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
