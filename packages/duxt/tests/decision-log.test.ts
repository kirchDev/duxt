import type { ContentNavigationItem } from '@nuxt/content';
import { describe, expect, it } from 'vitest';
import {
  decisionLogSections,
  foldDecisionLogs,
  sectionLookupPath
} from '../app/utils/decision-log';
import {
  findByPath,
  flattenedNavigationPages,
  isCurrentEntry,
  navigationCardItems,
  navigationPagePaths,
  recordsOf,
  sectionItems,
  sidebarGroups,
  trailBelowPrefix
} from '../app/utils/navigation-tree';
import { sectionsInEdition } from '../app/utils/section-scope';

/** #265: an `adr` folder is shown as its log, as Content hands it over. */
const page = (path: string, title = path): ContentNavigationItem => ({
  title,
  path
});
const adr = (base = '', name = 'adr'): ContentNavigationItem => ({
  title: 'Decisions',
  path: `${base}/${name}`,
  children: [
    { ...page(`${base}/${name}`, 'Decisions'), icon: 'lucide:gavel' },
    page(`${base}/${name}/0001-a`, 'A'),
    page(`${base}/${name}/0002-b`, 'B')
  ]
});
const folder = (
  path: string,
  ...children: ContentNavigationItem[]
): ContentNavigationItem => ({ title: path, path, page: false, children });
const tree = () => [
  page('/'),
  folder('/guides', page('/guides/one'), page('/guides/two')),
  folder('/contributing', page('/contributing/setup')),
  adr()
];
const paths = (items: ContentNavigationItem[]) =>
  items.map((item) => item.path);

const DEFAULT = { folder: 'adr' };

describe('foldDecisionLogs', () => {
  it('makes the folder one entry without children', () => {
    const log = findByPath(foldDecisionLogs(tree(), DEFAULT), '/adr')!;
    expect(log).toMatchObject({ title: 'Decisions', icon: 'lucide:gavel' });
    expect(log.children).toBeUndefined();
    expect(paths(recordsOf(log)!)).toEqual(['/adr/0001-a', '/adr/0002-b']);
  });

  it('takes the title and icon of the folder where it has its own', () => {
    const own = { ...adr(), title: 'ADRs', icon: 'lucide:scale' };
    expect(foldDecisionLogs([own], DEFAULT)[0]).toMatchObject({
      title: 'ADRs',
      icon: 'lucide:scale'
    });
  });

  it('takes the only listed page for the log where there is no index page', () => {
    // What duxt's releases before #265 have, their records hidden.
    const before = [folder('/adr', page('/adr/decision-log'))];
    const folded = foldDecisionLogs(before, DEFAULT);
    expect(folded[0]).toMatchObject({ title: '/adr', path: '/adr' });
    expect(folded[0]!.page).not.toBe(false);
    expect(paths(recordsOf(folded[0]!)!)).toEqual(['/adr/decision-log']);
    expect(sidebarGroups(folded, [{ to: '/adr' }])[0]!.items).toEqual([]);
    expect(isCurrentEntry(folded[0]!, '/adr/decision-log')).toBe(true);
    expect(isCurrentEntry(folded[0]!, '/adr/0001-a')).toBe(true);
  });

  it.each([
    ['several pages', [page('/adr/about'), page('/adr/0001-a')]],
    ['a single record', [page('/adr/0001-a')]],
    ['a single folder', [folder('/adr/old', page('/adr/old/a'))]]
  ])('leaves a folder without an index page and with %s', (_, children) => {
    const before = [folder('/adr', ...children)];
    expect(foldDecisionLogs(before, DEFAULT)).toEqual(before);
  });

  it('folds a log whose records are all hidden', () => {
    const [log] = foldDecisionLogs(
      [{ ...page('/adr'), children: [page('/adr')] }],
      DEFAULT
    );
    expect(recordsOf(log!)).toEqual([]);
    expect(isCurrentEntry(log!, '/adr/0001-a')).toBe(true);
  });

  it('lists every record when switched off', () => {
    expect(foldDecisionLogs(tree(), false)).toEqual(tree());
  });

  it.each(['decisions', '/decisions', '42.decisions'])(
    'takes another folder: %s',
    (name) => {
      const folded = foldDecisionLogs([adr(), adr('', 'decisions')], {
        folder: name
      });
      expect(folded.map((item) => !!recordsOf(item))).toEqual([false, true]);
    }
  );

  it('matches whole names, at any depth, below the source only', () => {
    const isLog = (item: ContentNavigationItem, prefix = '') =>
      JSON.stringify(foldDecisionLogs([item], DEFAULT, prefix)).includes(
        '"records"'
      );
    expect(isLog(adr('', 'old-adr'))).toBe(false);
    expect(isLog(folder('/project', adr('/project')))).toBe(true);
    expect(isLog(folder('/v1', adr('/v1')), '/v1')).toBe(true);
    // A source that is nothing but records keeps its sidebar.
    expect(isLog(adr(), '/adr')).toBe(false);
  });
});

describe('a log inside another section', () => {
  const placed = (section: string, items = tree(), prefix = '') =>
    foldDecisionLogs(items, { folder: 'adr', section }, prefix);

  it('moves the log to the end of that folder', () => {
    const folded = placed('contributing');
    expect(paths(folded)).toEqual(['/', '/guides', '/contributing']);
    expect(paths(folded[2]!.children!)).toEqual([
      '/contributing/setup',
      '/adr'
    ]);
  });

  it('follows the edition being read', () => {
    const versioned = folder(
      '/v1',
      folder('/v1/contributing', page('/v1/contributing/setup')),
      adr('/v1')
    );
    expect(
      paths(
        findByPath(
          placed('3.contributing', [versioned], '/v1'),
          '/v1/contributing'
        )!.children!
      )
    ).toEqual(['/v1/contributing/setup', '/v1/adr']);
  });

  it('makes a group of a section that was one page', () => {
    const folded = placed('contributing', [page('/contributing'), adr()]);
    expect(paths(folded)).toEqual(['/contributing']);
    expect(paths(folded[0]!.children!)).toEqual(['/contributing', '/adr']);
  });

  it('stays where it is when the edition has no such section', () => {
    expect(placed('missing')).toEqual(foldDecisionLogs(tree(), DEFAULT));
  });

  it('drops a folder the move leaves empty', () => {
    const folded = placed('guides', [
      folder('/guides', page('/guides/one')),
      folder('/project', adr('/project'))
    ]);
    expect(paths(folded)).toEqual(['/guides']);
  });

  it('puts the log and its records in that section', () => {
    const folded = placed('contributing');
    expect(sectionLookupPath(folded, '/adr/0001-a')).toBe('/contributing');
    expect(sectionLookupPath(folded, '/guides/one')).toBe('/guides/one');
    expect(
      decisionLogSections([{ label: 'G', to: '/guides' }], folded)
    ).toEqual([]);
    expect(paths(trailBelowPrefix(folded, '/adr/0001-a', ''))).toEqual([
      '/adr',
      '/adr/0001-a'
    ]);
  });
});

describe('a log as a section of its own', () => {
  const folded = foldDecisionLogs(tree(), DEFAULT);

  it('is added where no section holds it', () => {
    expect(
      decisionLogSections([{ label: 'Guides', to: '/guides' }], folded)
    ).toEqual([{ label: 'Decisions', to: '/adr', icon: 'lucide:gavel' }]);
  });

  it('is not added twice, nor to a site without sections', () => {
    expect(decisionLogSections([{ label: 'D', to: '/adr' }], folded)).toEqual(
      []
    );
    expect(decisionLogSections([], folded)).toEqual([]);
    const nested = foldDecisionLogs(
      [folder('/project', page('/project/a'), adr('/project'))],
      DEFAULT
    );
    expect(
      decisionLogSections([{ label: 'P', to: '/project' }], nested)
    ).toEqual([]);
  });

  it('is a link in the groups', () => {
    const groups = sidebarGroups(folded, [{ to: '/guides' }, { to: '/adr' }]);
    expect(groups.map((group) => group.items.length)).toEqual([2, 0]);
  });

  it('stays among the folders without sections', () => {
    expect(paths(sectionItems(folded, undefined, '/adr/0001-a'))).toEqual(
      paths(folded)
    );
    expect(paths(sectionItems(folded, '/adr', '/adr/0001-a'))).toEqual([
      '/adr'
    ]);
  });
});

describe('the records of a folded log', () => {
  const folded = foldDecisionLogs(tree(), DEFAULT);

  it('lead back to the log, known to the tree or not', () => {
    expect(paths(trailBelowPrefix(folded, '/adr/0002-b', ''))).toEqual([
      '/adr',
      '/adr/0002-b'
    ]);
    expect(paths(trailBelowPrefix(folded, '/adr/0003-hidden', ''))).toEqual([
      '/adr'
    ]);
    expect(paths(trailBelowPrefix(folded, '/adr', ''))).toEqual(['/adr']);
  });

  it('are prerendered, and no previous or next page', () => {
    expect(navigationPagePaths(folded)).toContain('/adr/0002-b');
    expect(paths(flattenedNavigationPages(folded))).not.toContain(
      '/adr/0002-b'
    );
  });

  it('are the cards of the log', () => {
    expect(
      paths(navigationCardItems(findByPath(folded, '/adr'), '/adr'))
    ).toEqual(['/adr/0001-a', '/adr/0002-b']);
  });

  it('can still be named by a section', () => {
    const sections = [{ to: '/adr/0001-a' }, { to: '/adr/0009-missing' }];
    expect(
      sectionsInEdition(sections, [{ prefix: '' }], '/guides/one', folded)
    ).toEqual([{ to: '/adr/0001-a' }]);
  });
});
