import type { Nuxt } from '@nuxt/schema';
import {
  splitLongStatements,
  type ContentManifest
} from '../build/content/content-statements';

/**
 * Keeps every statement of Content's dump short enough for Cloudflare D1.
 *
 * Content has no hook between building a dump and writing it, but its templates
 * carry the manifest they are rendered from. `nitro:config` runs after Content
 * has filled it and before any of them is written. For every database, not
 * only D1: the statements mean the same everywhere, and a content bundle must
 * not depend on where it was packed.
 *
 * Not on a dev server, where Content replaces a page's statements by position
 * and reads them from a local database without the limit.
 */
export default function duxtContentStatements(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options.dev || nuxt.options._prepare) return;

  nuxt.hook('nitro:config', () => {
    const manifest = nuxt.options.build.templates
      .filter((template) => template.filename?.startsWith('content/'))
      .map(
        (template) =>
          (template.options as { manifest?: ContentManifest } | undefined)
            ?.manifest
      )
      .find((candidate) => candidate?.dump && candidate.checksum);
    if (!manifest) {
      console.warn(
        "[duxt] Content's manifest was not found, so a very long page may be missing on Cloudflare D1."
      );
      return;
    }
    splitLongStatements(manifest);
  });
}
