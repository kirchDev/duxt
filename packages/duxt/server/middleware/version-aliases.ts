import { defineEventHandler, sendRedirect } from 'h3';
import redirectTables from '#duxt/redirects';
import { versionAliasLocation } from '../../build/sources/version-alias-redirect';
import { staticPathKey } from '../../modules/runtime/content-bundles/static-path';

/**
 * A release's former URL — `/v0.17.1/…` — answered with a 301 to the same page
 * in the line that took it in, `/0.17.x/…` (`releases.select`).
 *
 * A middleware rather than route rules for the reason the retired sections
 * have one: a rule per release, per page and per locale grows with every
 * release, and Nitro copies its route rules into every request's runtime
 * config. This is one prefix check per former release. With none it returns
 * at once.
 */
export default defineEventHandler((event) => {
  const aliases = redirectTables.versionAliases;
  if (!aliases?.aliases.length) return;
  if (redirectTables.health?.includes(staticPathKey(event.path))) return;

  const target = versionAliasLocation(
    event.path,
    aliases.aliases,
    aliases.locales
  );
  if (!target) return;

  return sendRedirect(event, target, 301);
});
