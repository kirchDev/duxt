import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist/wght-italic.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter/wght-italic.css';
import code from '#build/create-code';
import type { ThemeTokens } from '@duxt/lib/theme-presets';
import { adoptCode, codeTokens } from './code';
import type { CreatePreview } from './preview';

/**
 * Prepares the framed page once it is hydrated. Only the frame of `/create`
 * imports this file, and with it the fonts and the prepared code colours.
 */
export function prepareFramedPage(): Pick<CreatePreview, 'apply'> {
  // All of it: the commands of every package manager are in the page, hidden.
  for (const block of document.querySelectorAll('pre code'))
    adoptCode(block, code);
  // One view of everything a theme changes: a note, and the code above it.
  // `scrollIntoView` would move the page around the frame as well.
  const note = document.querySelector('main [data-slot="alert"]');
  if (note)
    window.scrollTo({
      top: window.scrollY + note.getBoundingClientRect().bottom - innerHeight,
      behavior: 'instant'
    });

  // A rule per mode, as the build of a site writes them, so that the page's own
  // light and dark switch needs nothing from here.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(':root {} .dark {}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const [light, dark] = [...sheet.cssRules] as [CSSStyleRule, CSSStyleRule];
  const write = ({ style }: CSSStyleRule, tokens: ThemeTokens) => {
    const gone = Array.from(style).filter(
      (name) => !Object.hasOwn(tokens, name.slice(2))
    );
    for (const name of gone) style.removeProperty(name);
    for (const [name, value] of Object.entries(tokens))
      style.setProperty(`--${name}`, value);
  };

  return {
    apply(tokens, preset) {
      const colours = codeTokens(code, preset);
      write(light, { ...tokens.light, ...colours.light });
      write(dark, { ...tokens.dark, ...colours.dark });
    }
  };
}
