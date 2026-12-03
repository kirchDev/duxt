import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const packages = fileURLToPath(new URL('../..', import.meta.url));

function vueFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return vueFiles(path);
    return name.endsWith('.vue') ? [path] : [];
  });
}

// #200: the container width is one token a consumer redefines. A component
// that writes the number itself stays at 90rem when the site asked for `none`.
it('reads the container width from its token in every layer component', () => {
  const hardCoded = ['duxt/app', 'duxt-wiki/app']
    .flatMap((app) => vueFiles(join(packages, app)))
    .filter((file) =>
      /max-w-\[\d+(?:\.\d+)?(?:rem|px)\]|max-w-screen-(?:xl|2xl)/.test(
        readFileSync(file, 'utf8')
      )
    )
    .map((file) => file.slice(packages.length));

  expect(hardCoded).toEqual([]);
});

it('defines the token with the other tokens, where a consumer outranks it', () => {
  const css = readFileSync(
    join(packages, 'duxt/app/assets/css/duxt.css'),
    'utf8'
  );
  const layer = /@layer \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';

  expect(layer).toMatch(/--duxt-container-width:\s*90rem;/);
});
