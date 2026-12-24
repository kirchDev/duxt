import type { DuxtDirection } from './direction';

/** Letters of the scripts written right to left: Hebrew, Arabic and theirs. */
const RTL =
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
const LETTER = /\p{L}/u;

/**
 * The direction of a text that runs AGAINST the layout, or nothing.
 *
 * An English title in an Arabic sidebar is laid out by the sidebar and has to
 * be read by its own rules: without this, "Only in English (for now)." ends
 * with its full stop on the left.
 *
 * Not `dir="auto"`, which looks at the first letter only. An Arabic title that
 * starts with a product name would turn left-to-right as a whole. In a
 * right-to-left layout one right-to-left letter is enough to leave the text
 * alone; in a left-to-right one, the first letter has to be one.
 *
 * Nothing is returned for a text that already fits, so a page in one direction
 * renders the markup it always did.
 */
export function foreignDirection(
  text: string | undefined | null,
  layout: DuxtDirection
): DuxtDirection | undefined {
  if (!text) return undefined;

  if (layout === 'rtl') {
    return !RTL.test(text) && LETTER.test(text) ? 'ltr' : undefined;
  }

  const first = LETTER.exec(text)?.[0];
  return first && RTL.test(first) ? 'rtl' : undefined;
}
