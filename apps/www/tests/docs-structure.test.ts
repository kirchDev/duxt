import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import before from './fixtures/docs-paths.json' with { type: 'json' };

/**
 * The documentation's shape after #223, in every language: folders are
 * sidebar groups titled by their `.navigation.yml`, never by an index page; no
 * page moved; and every URL an index page had redirects into its folder. The
 * decision log is the exception (#265): its folder is one entry, its `index.md`.
 *
 * `fixtures/docs-paths.json` is every page and folder path the English tree
 * serves since the feature-page rewrite, which broke the URLs before it on
 * purpose. A page may be added; one that leaves it has moved a URL, which is a
 * decision of its own, and it keeps that URL working through a `redirectFrom`
 * entry on the page it moved to.
 *
 * The translations still have the tree before that rewrite until they are
 * generated from it again, so the path checks read the English tree alone
 * until then (`pathsChecked`).
 */
const docs = join(import.meta.dirname, '..', '..', '..', 'docs');
const trees = ['', 'de', 'es', 'fr', 'pt'];
const locales = new Set(trees.filter(Boolean));

const segment = (name: string) => name.replace(/^\d+\./, '');
const urlOf = (file: string) => {
  const parts = file.replace(/\.md$/, '').split('/').map(segment);
  if (parts.at(-1) === 'index') parts.pop();
  return `/${parts.join('/')}`;
};

function walk(root: string, directory = root): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    const rel = relative(root, path);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('_')) return [];
      if (directory === root && locales.has(entry.name)) return [];
      return walk(root, path);
    }
    return entry.isFile() ? [rel] : [];
  });
}

const frontmatter = (file: string) =>
  /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
const titleOf = (yaml: string) =>
  /^title:\s*(.+)$/m
    .exec(yaml)?.[1]
    ?.replace(/^["']|["']$/g, '')
    .trim();
const redirectsOf = (yaml: string) =>
  [
    ...(/^redirectFrom:\n((?:\s+- .+\n?)+)/m.exec(yaml)?.[1] ?? '').matchAll(
      /- (.+)/g
    )
  ].map((match) => match[1]!.trim());

describe.each(trees)('the documentation tree %s (#223)', (tree) => {
  const root = join(docs, tree);
  const pathsChecked = tree === '';
  const files = walk(root);
  const pages = files.filter((file) => file.endsWith('.md'));
  // Every folder on the way to a page, including one that holds only
  // folders (`6.composables/`).
  const folders = [
    ...new Set(
      pages.flatMap((file) =>
        file
          .split('/')
          .slice(0, -1)
          .map((_, index, parts) => parts.slice(0, index + 1).join('/'))
      )
    )
  ];

  it('has no index page in any folder but the decision log', () => {
    expect(
      pages.filter((file) => /(^|\/)index\.md$/.test(file)).sort()
    ).toEqual(['99.adr/index.md', 'index.md']);
  });

  const groups = folders.filter((folder) => folder !== '99.adr');

  it.each(groups)('titles %s with its .navigation.yml', (folder) => {
    const file = join(root, folder, '.navigation.yml');
    expect(existsSync(file), `${folder}/.navigation.yml`).toBe(true);
    const title = titleOf(readFileSync(file, 'utf8'));
    expect(title, `${folder} has a title`).toBeTruthy();

    // No entry in the group repeats the group's own title.
    const entries = pages
      .filter((file) => file.split('/').slice(0, -1).join('/') === folder)
      .map((file) => titleOf(frontmatter(join(root, file))));
    expect(entries, `${folder} lists itself`).not.toContain(title);
  });

  const served = new Set(pages.map(urlOf));
  const claims = pages.flatMap((file) =>
    redirectsOf(frontmatter(join(root, file))).map((from) => ({
      from,
      to: urlOf(file)
    }))
  );
  // Every former URL that is a folder now, not a page.
  const formerIndexes = (before as string[]).filter(
    (path) =>
      !served.has(path) &&
      folders.some((folder) => urlOf(`${folder}.md`) === path)
  );

  it.runIf(pathsChecked)(
    'keeps every page path it had, or redirects it once',
    () => {
      expect(
        (before as string[]).filter(
          (path) =>
            !served.has(path) &&
            !formerIndexes.includes(path) &&
            claims.filter((claim) => claim.from === path).length !== 1
        )
      ).toEqual([]);
    }
  );

  it('keeps one level below a section, and a section short enough to scan', () => {
    expect(folders.filter((folder) => folder.includes('/'))).toEqual([]);
    for (const folder of groups)
      expect(
        pages.filter((file) => file.startsWith(`${folder}/`)).length,
        `${folder} is a list nobody scans: merge its pages by topic`
      ).toBeLessThanOrEqual(8);
  });

  it('leaves the decision log to the default (#265)', () => {
    // The log names its entry, and no record needs a setting of its own.
    expect(existsSync(join(root, '99.adr/.navigation.yml'))).toBe(false);
    expect(
      pages.filter(
        (file) =>
          file.startsWith('99.adr/') &&
          /^navigation:/m.test(frontmatter(join(root, file)))
      )
    ).toEqual([]);
    expect(claims.filter((claim) => claim.to === '/adr')).toEqual([
      { from: '/adr/decision-log', to: '/adr' }
    ]);
  });

  it.runIf(pathsChecked).each([
    ['04.content-types/1.openapi.md', 'api-reference', 'app/app.config.ts'],
    ['04.content-types/2.bruno.md', 'api-reference', 'app/app.config.ts'],
    ['04.content-types/4.terraform.md', 'tfplugindocs', 'app/app.config.ts'],
    ['04.content-types/5.wiki.md', 'wiki', 'app/app.config.ts'],
    ['07.discovery/3.typesense.md', 'typesense', 'nuxt.config.ts'],
    ['07.discovery/4.meilisearch.md', 'meilisearch', 'nuxt.config.ts']
  ])('opens %s like every add-on page', (file, name, config) => {
    // One paragraph, then the layer (a sentence, the command, `extends`), then
    // the setup (a sentence, its config). Details come after.
    const body = readFileSync(join(root, file), 'utf8').replace(
      /^---\n[\s\S]*?\n---\n/,
      ''
    );
    const [intro, layer, setup] = body.split(/^## .+\n/m);
    const pack = `@kirchdev/duxt-${name}`;
    expect(intro!.trim()).not.toContain('\n\n');
    expect(intro).not.toContain('::');
    const blocks = layer!.trim().split('\n\n');
    expect(blocks[0]).toContain(`\`${pack}\``);
    expect(blocks[0]).toMatch(/:$/);
    expect(blocks[1]).toBe(`::package-managers{command="add -D ${pack}"}\n::`);
    expect(blocks[2]).toMatch(/^```ts \[nuxt\.config\.ts\]/);
    const steps = setup!.trim().split('\n\n');
    expect(steps[0]).toMatch(/:$/);
    expect(steps[1]!.startsWith(`\`\`\`ts [${config}]`)).toBe(true);
  });

  it('writes what the site renders', () => {
    for (const file of pages) {
      const source = readFileSync(join(root, file), 'utf8');
      // GitHub's alert syntax prints as text here; the site has `::callout`.
      expect(source, file).not.toMatch(/^> \[!\w+\]/m);
      // YAML reads ` #` in a plain value as a comment and drops the rest.
      expect(frontmatter(join(root, file)), file).not.toMatch(
        /^(title|description): [^"'].* #/m
      );
    }
  });

  it('never redirects a path it serves', () => {
    expect(claims.filter((claim) => served.has(claim.from))).toEqual([]);
  });

  it.runIf(pathsChecked)(
    'redirects every former index URL to a page in its folder',
    () => {
      // The section names that outlived the move to topic pages.
      expect(formerIndexes.length).toBeGreaterThan(1);
      for (const path of formerIndexes) {
        const owners = claims.filter((claim) => claim.from === path);
        expect(owners.length, `${path} is claimed once`).toBe(1);
        expect(
          owners[0]!.to.startsWith(`${path}/`),
          `${path} stays inside`
        ).toBe(true);
      }
    }
  );
});
