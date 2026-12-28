import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import { FEW_RELEASES } from '../app/edition-tags.ts';
import {
  OFFLINE_EDITIONS,
  missingOfflineEditions
} from '../scripts/offline-editions.ts';

/**
 * Under `DUXT_OFFLINE=1` the released editions are folders `pnpm check:offline`
 * unpacks. Set by hand, without that command, the folders are missing and
 * Content would publish empty editions: refuse instead, naming them.
 */
export default function wwwOfflineEditions(_options: unknown, nuxt: Nuxt) {
  if (process.env.DUXT_OFFLINE !== '1') return;

  const repository = join(nuxt.options.rootDir, '..', '..');
  const missing = missingOfflineEditions({
    tags: FEW_RELEASES,
    into: join(repository, OFFLINE_EDITIONS)
  });
  if (missing.length)
    throw new Error(
      `DUXT_OFFLINE=1 without the unpacked editions of ${missing.join(', ')}. ` +
        'Only `pnpm check:offline` sets that variable; it unpacks them first.'
    );
}
