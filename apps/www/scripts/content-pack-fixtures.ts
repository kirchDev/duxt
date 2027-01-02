import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { join } from 'node:path';

export type ContentFixture =
  | 'extensions'
  | 'infobox'
  | 'wiki-unchanged'
  | 'wiki-renamed'
  | 'wikilinks';

/** The same edits for a pack in this checkout and one prepared ahead of CI's
 * site build. Keep their lifetime inside the check, including a failed pack. */
export function contentFixture(site: string, name: ContentFixture) {
  const wiki = join(site, 'fixtures/wiki-fixture/docs');
  const originals = new Map<string, string | undefined>();
  const save = (path: string) => {
    originals.set(
      path,
      existsSync(path) ? readFileSync(path, 'utf8') : undefined
    );
  };
  const edit = (path: string, replace: (source: string) => string) => {
    const source = readFileSync(path, 'utf8');
    originals.set(path, source);
    writeFileSync(path, replace(source));
  };
  return {
    change() {
      if (process.env.CI_PREPARED_PACK) return;
      if (name === 'wiki-unchanged') return;
      if (name === 'extensions') {
        edit(
          join(site, 'fixtures/build-extension/page-types/index.md'),
          (text) => text.replace('---\n', '---\ntype: fixture-category\n')
        );
        edit(join(wiki, 'target.md'), (text) =>
          text.replace(
            'categories: [Modes]',
            'categories: [Modes, Fresh group]'
          )
        );
        edit(join(wiki, 'category/modes.md'), (text) =>
          text.replace(
            'categories: [Catalog]',
            'categories: [Catalog, Fresh group]'
          )
        );
        const added = join(wiki, 'bundled.md');
        save(added);
        writeFileSync(
          added,
          '---\ntitle: Bundled article\ncategories: [Modes, Fresh group]\n---\nNew content without an image rebuild.\n'
        );
      } else if (name === 'infobox') {
        edit(join(wiki, 'infobox-sprint.md'), (text) =>
          text
            .replace('type="mode"', 'type="season"')
            .replace(
              ':::infobox-group',
              ':::infobox-row{label="Phase" key="phase"}\nExperimental\n:::\n:::infobox-group'
            )
        );
        edit(join(wiki, 'infobox-catalog.md'), (text) =>
          text.replace(
            'type="mode" where="status=Available" columns="title,version,duration,release"',
            'type="season" where="phase=Experimental" columns="title,phase"'
          )
        );
      } else {
        const links = name === 'wikilinks';
        const original = join(wiki, links ? 'wikilink-target.md' : 'target.md');
        const renamed = join(
          wiki,
          links ? 'wikilink-target-moved.md' : 'renamed.md'
        );
        const source = readFileSync(original, 'utf8');
        originals.set(original, source);
        save(renamed);
        renameSync(original, renamed);
        // A body no earlier run wrote. A parse-cache row for the new path
        // would otherwise let Content skip the parse the assertion observes.
        writeFileSync(
          renamed,
          (links
            ? source
            : source.replace('title: Élite_%', 'title: Renamed')) +
            `\n<!-- check-${links ? 'wikilinks' : 'wiki'} run ${process.pid}-${Date.now()} -->\n`
        );
      }
    },
    restore() {
      for (const [file, text] of originals) {
        if (text === undefined) rmSync(file, { force: true });
        else writeFileSync(file, text);
      }
    }
  };
}
