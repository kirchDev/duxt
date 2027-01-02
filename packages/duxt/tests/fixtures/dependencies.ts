import { mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Link the installed packages and scopes. Nuxt writes its own node_modules/.cache
 * for each site, even when the offline gate mounts the dependencies read-only. */
export function linkFixtureDependencies(root: string) {
  const installed = fileURLToPath(
    new URL('../../node_modules', import.meta.url)
  );
  const local = join(root, 'node_modules');
  mkdirSync(local);
  for (const name of readdirSync(installed)) {
    if (!name.startsWith('.'))
      symlinkSync(join(installed, name), join(local, name), 'junction');
  }
}
