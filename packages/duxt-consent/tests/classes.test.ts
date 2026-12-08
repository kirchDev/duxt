import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

/**
 * Tailwind reads the core's `app/`, not this package, so a utility the core
 * does not use has no CSS here. `duxt-consent-*` is the component's own.
 */
it('uses only utilities the core’s stylesheet has', () => {
  const core = new Set(
    readdirSync(path('../../duxt/app'), {
      recursive: true,
      withFileTypes: true
    })
      .filter((entry) => /\.(?:vue|ts)$/.test(entry.name))
      .flatMap((entry) =>
        readFileSync(join(entry.parentPath, entry.name), 'utf8').split(
          /[\s"'`]+/
        )
      )
  );
  const used = readFileSync(path('../app/components/DuxtConsent.vue'), 'utf8')
    .matchAll(/\sclass="([^"]+)"/g)
    .flatMap(([, value]) => value!.split(/\s+/))
    .toArray();

  expect(used.length).toBeGreaterThan(50);
  expect(
    used.filter((name) => !name.startsWith('duxt-consent-') && !core.has(name))
  ).toEqual([]);
});
