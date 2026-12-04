import { defineEventHandler, sendRedirect } from 'h3';
import redirectTables from '#duxt/redirects';
import { retiredSectionRedirect } from '../../build/sections/sections-retired';

/**
 * The per-version URLs a version-neutral section used to have — the
 * changelog's `/v2.x/releases/…` (#220) — answered with a 301: the same
 * release where the section has it, the section's overview where it does not.
 *
 * A middleware rather than route rules: a rule per release, per retired
 * version and per locale came to thousands on duxt.app, and Nitro copies its
 * route rules into the runtime config every request reads. This is one prefix
 * check per retired version. With nothing retired it returns at once.
 */
export default defineEventHandler((event) => {
  const retired = redirectTables.retiredSections;
  if (!retired?.sections.length) return;

  const [path, query] = event.path.split('?') as [string, string?];
  const target = retiredSectionRedirect(
    path,
    retired.sections,
    retired.locales,
    retired.reserved
  );
  if (!target) return;

  return sendRedirect(event, query ? `${target}?${query}` : target, 301);
});
