import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist/wght-italic.css';
import '@fontsource-variable/geist-mono/wght.css';
import '@fontsource-variable/geist-mono/wght-italic.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource-variable/jetbrains-mono/wght-italic.css';
import type {
  ThemeTokens,
  ThemeCode,
  ThemeModes
} from '@duxt/lib/theme-presets';
import { adoptCode, codeTokens, type CreateCode } from './code';
import type { CreatePreview } from './preview';

/**
 * Both sites load the preview fonts after hydration. The caller supplies the
 * highlighted code from its own Nuxt build.
 */
export function prepareFramedPage(
  code: CreateCode
): Pick<CreatePreview, 'apply'> {
  // An overflowing example needs a tab stop so a keyboard can scroll it.
  // Leave short snippets and the page's own focus targets alone.
  const scrollers = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (!target.isConnected) scrollers.unobserve(target);
      else if (target.scrollWidth > target.clientWidth)
        target.setAttribute('tabindex', '0');
      else target.removeAttribute('tabindex');
    }
  });

  // Navigating the app or revealing a Preview's source tab can mount new
  // code long after hydration. The spans adoptCode adds contain no blocks.
  const prepared = new WeakSet<Element>();
  const prepare = (block: Element) => {
    if (prepared.has(block)) return;
    const scroller = block.closest('.overflow-x-auto');
    if (scroller && !scroller.hasAttribute('tabindex'))
      scrollers.observe(scroller);
    if (adoptCode(block, code)) prepared.add(block);
  };
  const colour = (root: Element) => {
    if (root.matches('pre code')) prepare(root);
    for (const block of root.querySelectorAll('pre code')) prepare(block);
  };
  colour(document.body);
  const added = new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.addedNodes)
        if (node instanceof Element) colour(node);
  });
  added.observe(document.body, { childList: true, subtree: true });

  // A rule per mode, as the build of a site writes them, so that the page's own
  // light and dark switch needs nothing from here.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(':root {} .dark {}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const [light, dark] = [...sheet.cssRules] as [CSSStyleRule, CSSStyleRule];
  const write = (
    { style }: CSSStyleRule,
    tokens: ThemeTokens,
    previous: ThemeTokens = {}
  ) => {
    for (const name of Object.keys(previous))
      if (!Object.hasOwn(tokens, name)) style.removeProperty(`--${name}`);
    for (const [name, value] of Object.entries(tokens))
      if (value !== previous[name]) style.setProperty(`--${name}`, value);
  };

  let previous: ThemeModes<ThemeTokens> | undefined;
  let syntax: ThemeCode | undefined;
  let resume = 0;
  return {
    apply(tokens, preset) {
      if (previous) {
        // A palette edit would start a colour transition on every link and
        // button. Skip just that paint, then restore normal interactions.
        const root = document.documentElement;
        root.setAttribute('data-duxt-settling', '');
        cancelAnimationFrame(resume);
        resume = requestAnimationFrame(() => {
          resume = requestAnimationFrame(() =>
            root.removeAttribute('data-duxt-settling')
          );
        });
      }
      write(light, tokens.light, previous?.light);
      write(dark, tokens.dark, previous?.dark);
      previous = tokens;
      if (syntax !== preset) {
        const colours = codeTokens(code, preset);
        write(light, colours.light);
        write(dark, colours.dark);
        syntax = preset;
      }
      document.getElementById('create-initial-colours')?.remove();
    }
  };
}
