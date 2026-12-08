import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync
} from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { compileScript, parse, registerTS } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vitest';

/**
 * Every layer component compiles the way a CONSUMER's build compiles it (#179).
 *
 * `defineProps<T>()` makes Vue's SFC compiler resolve `T` itself, through the
 * nearest `tsconfig.json` — never through Vite's `alias`. Inside this workspace
 * the root tsconfig maps `@duxt/*` onto `packages/duxt/app/*`, so a props type
 * imported from `@duxt/…` resolves and the site builds. Installed under a
 * consumer's `node_modules`, nothing maps `@duxt`, and `nuxt build` fails with
 * "Failed to resolve import source". The workspace build of `apps/www` cannot
 * see that, so this compiles each component with every tsconfig hidden.
 *
 * Relative imports still resolve (the compiler follows them itself), and so do
 * packages; an alias does not. The fix it asks for: declare the props' keys in
 * the component, `defineProps<{ page: DuxtPageTemplateProps['page']; … }>()` —
 * a prop's VALUE type may still come from anywhere, because the compiler only
 * needs it for a runtime hint and gives up on it quietly.
 */
const packages = fileURLToPath(new URL('../../', import.meta.url));
const layers = [
  'duxt',
  'duxt-api-reference',
  'duxt-wiki',
  'duxt-typesense',
  'duxt-meilisearch',
  'duxt-posthog',
  'duxt-consent'
];

registerTS(() => ts);

/** The filesystem a consumer's compiler sees: the same files, no tsconfig mapping `@duxt`. */
const consumerFs = {
  fileExists: (file: string) =>
    basename(file) !== 'tsconfig.json' &&
    existsSync(file) &&
    statSync(file).isFile(),
  readFile: (file: string) =>
    basename(file) === 'tsconfig.json' ? undefined : readFileSync(file, 'utf8'),
  realpath: (file: string) => realpathSync(file)
};

function components(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return components(path);
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

const files = layers.flatMap((layer) =>
  components(join(packages, layer, 'app'))
);

describe('layer components compile without the workspace tsconfig', () => {
  it('finds the components it checks', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('resolves every macro type the way a consumer build does', () => {
    const failures = files.flatMap((file) => {
      const { descriptor } = parse(readFileSync(file, 'utf8'), {
        filename: file
      });
      if (!descriptor.scriptSetup) return [];
      try {
        compileScript(descriptor, { id: 'consumer', fs: consumerFs });
        return [];
      } catch (error) {
        const message = String((error as Error).message).split('\n')[0];
        return [`${relative(packages, file)}: ${message}`];
      }
    });

    expect(failures).toEqual([]);
  }, 120_000);
});
