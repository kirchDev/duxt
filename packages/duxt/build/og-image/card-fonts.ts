import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';

/**
 * The scripts the layer brings a card font for, by their ISO 15924 code.
 *
 * The Arabic one has to hold its letters READY-MADE. satori moves an attached
 * mark down where the font says up, so a font that puts `أ` together from an
 * alef and a hamza draws the hamza into the alef.
 */
const SCRIPTS = { Arab: 'arabic', Hebr: 'hebrew' } as const;
const PACKAGES = { arabic: 'ibm-plex-sans-arabic', hebrew: 'noto-sans-hebrew' };
const WEIGHTS = [400, 700];

type CardFont = (typeof SCRIPTS)[keyof typeof SCRIPTS];

const css = (font: CardFont) =>
  fileURLToPath(
    new URL(`../../app/assets/css/card-font-${font}.css`, import.meta.url)
  );

/**
 * The card fonts a list of locales needs.
 *
 * By SCRIPT, not by direction or by name: a site that declares `fa-IR` or
 * `ur-PK` itself writes with Arabic letters too.
 */
export function cardFonts(codes: readonly string[]): CardFont[] {
  const fonts = codes.flatMap((code) => {
    try {
      const { script } = new Intl.Locale(code).maximize();
      return SCRIPTS[script as keyof typeof SCRIPTS] ?? [];
    } catch {
      return [];
    }
  });

  return [...new Set(fonts)].sort();
}

/**
 * Gives the social cards letters for Arabic and Hebrew.
 *
 * nuxt-og-image bundles one font, with Latin letters only, and draws every
 * other letter as an empty box. It takes further faces from the site's
 * stylesheets, so a site that serves one of these scripts gets a stylesheet
 * naming them and the files behind it as public assets, which is where the
 * renderer finds them in development and on a deployed site.
 *
 * The prerenderer is a Nitro of its own that serves no public assets, and the
 * renderer falls back to asking it for the file. It gets a route for that.
 *
 * A site without such a locale gets neither. Other scripts are the site's to
 * bring, in the same way: `docs/03.sources/3.languages.md`.
 */
export function setupCardFonts(nuxt: Nuxt) {
  const locales = nuxt.options.i18n?.locales ?? [];
  const fonts = cardFonts(
    locales.map((locale) => (typeof locale === 'string' ? locale : locale.code))
  );
  const directory = join(nuxt.options.rootDir, '.data/duxt-card-fonts');

  rmSync(directory, { recursive: true, force: true });
  if (!fonts.length) return;

  const target = join(directory, '_duxt/fonts');
  mkdirSync(target, { recursive: true });
  const { resolve } = createRequire(import.meta.url);

  for (const font of fonts) {
    const files = join(
      dirname(resolve(`@fontsource/${PACKAGES[font]}/package.json`)),
      'files'
    );
    for (const weight of WEIGHTS) {
      const file = `${PACKAGES[font]}-${font}-${weight}-normal.woff`;
      copyFileSync(join(files, file), join(target, file));
    }
    nuxt.options.css.push(css(font));
  }

  nuxt.hook('nitro:config', (nitro) => {
    (nitro.publicAssets ??= []).push({ dir: directory, maxAge: 0 });
  });
  nuxt.hook('nitro:init', (nitro) => {
    nitro.hooks.hook('prerender:config', (config) => {
      config.serverAssets = [
        ...(config.serverAssets ?? []),
        { baseName: 'duxt-card-fonts', dir: target }
      ];
      config.handlers = [
        ...(config.handlers ?? []),
        {
          route: '/_duxt/fonts/:file',
          handler: fileURLToPath(
            new URL('../../server/og-image/card-font.ts', import.meta.url)
          )
        }
      ];
    });
  });
}
