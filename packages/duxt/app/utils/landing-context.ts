import type { InjectionKey } from 'vue';

/**
 * Is this landing shell part of a page's Markdown (`::landing-shell`)?
 *
 * The page around it draws the version notice then, and a second one inside
 * would say the same thing twice.
 */
export const DUXT_LANDING_IN_CONTENT: InjectionKey<boolean> = Symbol(
  'duxt-landing-in-content'
);
