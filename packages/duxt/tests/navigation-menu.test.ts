import { describe, expect, it } from 'vitest';
import {
  megaCells,
  megaColumns,
  menuAnchor,
  menuCurrent,
  menuDisplay,
  menuEntries,
  menuOwns,
  menuPaths,
  menuTargets
} from '../app/utils/navigation-menu';
import {
  currentSection,
  sectionsForPath,
  sectionsInEdition
} from '../app/utils/section-scope';

const tree = {
  label: 'Network',
  children: [
    { label: 'Forums', to: '/forums' },
    {
      label: 'Ranks',
      children: [{ label: 'VIP', to: '/ranks/vip' }]
    }
  ]
};

describe('navbar menus', () => {
  it('collects every destination at any depth', () => {
    expect(menuTargets(tree)).toEqual(['/forums', '/ranks/vip']);
    expect(menuAnchor(tree)).toBe('/forums');
  });

  it('owns a page anywhere inside the menu', () => {
    expect(menuOwns(tree, '/ranks/vip/perks')).toBe(true);
    expect(menuOwns(tree, '/ranks-old')).toBe(false);
  });

  it('keeps a menu that names a page from losing it', () => {
    const entries = menuEntries({
      label: 'Guides',
      to: '/guides',
      menu: 'mega',
      children: [{ label: 'One', to: '/guides/one' }]
    });

    expect(entries.map((entry) => entry.to)).toEqual([
      '/guides',
      '/guides/one'
    ]);
    expect(entries[0]?.children).toBeUndefined();
    expect(entries[0]?.menu).toBeUndefined();
  });

  it('lists only the children when there is no page to lead with', () => {
    expect(menuEntries(tree)).toEqual(tree.children);
  });

  it('leads a menu with a plain row, not with its column image', () => {
    const [lead] = menuEntries({
      label: 'Guides',
      to: '/guides',
      image: '/guides.png',
      display: 'feature',
      children: [{ label: 'One', to: '/guides/one' }]
    });

    expect(lead && menuDisplay(lead)).toBe('row');
  });

  it('draws an entry as asked, else as a card when it has an image', () => {
    expect(menuDisplay({ label: 'A' })).toBe('row');
    expect(menuDisplay({ label: 'A', image: '/a.png' })).toBe('card');
    expect(
      menuDisplay({ label: 'A', image: '/a.png', display: 'feature' })
    ).toBe('feature');
  });
});

describe('menus on another version of a generated section', () => {
  const section = (
    prefix: string,
    extra: {
      isDefault?: boolean;
      edition?: string;
      repo?: string;
      declaration?: number;
      versioning?: 'global' | 'per-version';
    } = {}
  ) => {
    const { declaration = 0, versioning = 'per-version', ...source } = extra;
    return {
      prefix,
      repo: 'demo',
      isDefault: false,
      ...source,
      generated: { declaration, versioning }
    };
  };
  const docs = [
    { prefix: '/docs', repo: 'demo', isDefault: true },
    { prefix: '/docs/v2.x', repo: 'demo', isDefault: false }
  ];
  const versions = [
    section('/openapi', { isDefault: true }),
    section('/main/openapi'),
    section('/v2.x/openapi'),
    section('/v1.x/openapi')
  ];
  const sources = [
    ...docs,
    ...versions,
    section('/changelog', {
      isDefault: true,
      declaration: 1,
      versioning: 'global'
    })
  ];
  const menu = { children: [{ to: '/openapi' }] };
  const owns = (to: string, path: string, manifest = sources) =>
    menuOwns({ children: [{ to }] }, ...menuPaths(path, manifest));

  it.each(['/v2.x/openapi', '/v1.x/openapi/shipments', '/main/openapi'])(
    'owns %s through the entry for the default version',
    (path) => {
      expect(menuOwns(menu, ...menuPaths(path, sources))).toBe(true);
    }
  );

  it.each(['/v2.x/openapi-old', '/changelog', '/docs/v2.x'])(
    'does not own %s',
    (path) => {
      expect(menuOwns(menu, ...menuPaths(path, sources))).toBe(false);
    }
  );

  it('keeps an entry for a fixed version to that version', () => {
    expect(owns('/v1.x/openapi', '/v1.x/openapi/shipments')).toBe(true);
    expect(owns('/v1.x/openapi', '/openapi')).toBe(false);
    expect(owns('/v1.x/openapi', '/v2.x/openapi')).toBe(false);
  });

  it('marks an entry for one operation only on that operation', () => {
    const operation = '/openapi/demo/echoconsignment';

    expect(owns(operation, `/main${operation}`)).toBe(true);
    expect(owns(operation, '/v2.x/openapi/consignments')).toBe(false);
  });

  it('keeps sections with one slug apart by declaration', () => {
    const manifest = [
      ...versions,
      section('/api/openapi', { isDefault: true, declaration: 2 }),
      section('/api/v2.x/openapi', { declaration: 2 })
    ];

    expect(owns('/openapi', '/api/v2.x/openapi', manifest)).toBe(false);
    expect(owns('/api/openapi', '/v2.x/openapi', manifest)).toBe(false);
    expect(owns('/api/openapi', '/api/v2.x/openapi', manifest)).toBe(true);
  });

  it('keeps sections with one slug apart by edition', () => {
    const manifest = ['go', 'php'].flatMap((edition) => [
      section(`/${edition}/openapi`, { isDefault: true, edition }),
      section(`/${edition}/v2.x/openapi`, { edition })
    ]);

    expect(owns('/go/openapi', '/php/v2.x/openapi', manifest)).toBe(false);
    expect(owns('/php/openapi', '/go/v2.x/openapi', manifest)).toBe(false);
    expect(owns('/php/openapi', '/php/v2.x/openapi', manifest)).toBe(true);
  });

  it('reads only the real path without a default version', () => {
    const path = '/v2.x/openapi';

    expect(menuPaths(path, versions.slice(1))).toEqual([path]);
    expect(menuPaths(path, [])).toEqual([path]);
  });

  it('leaves documentation and global sections at their own path', () => {
    expect(menuPaths('/docs/v2.x/guide', sources)).toEqual([
      '/docs/v2.x/guide'
    ]);
    expect(menuPaths('/changelog/v1', sources)).toEqual(['/changelog/v1']);
  });

  it('calls an entry the page only where it opens the page being read', () => {
    const current = (to: string, path: string) =>
      menuCurrent(to, menuPaths(path, sources));

    expect(current('/openapi', '/openapi')).toBe('page');
    expect(current('/openapi', '/openapi/shipments')).toBe('true');
    expect(current('/openapi', '/v2.x/openapi')).toBe('true');
    expect(current('/v2.x/openapi', '/v2.x/openapi')).toBe('page');
    expect(current('/bruno', '/v2.x/openapi')).toBeUndefined();
    expect(current('/', '/v2.x/openapi')).toBeUndefined();
  });
});

describe('mega menu cells', () => {
  const cell = (label: string, extra: Partial<DuxtLink> = {}) => ({
    label,
    ...extra
  });

  it('counts columns from the spans, up to four, unless configured', () => {
    expect(
      megaColumns({ label: 'M', children: [cell('a', { span: 2 }), cell('b')] })
    ).toBe(3);
    expect(
      megaColumns({ label: 'M', children: Array(6).fill(cell('a')) })
    ).toBe(4);
    expect(megaColumns({ label: 'M', columns: 6, children: [] })).toBe(6);
  });

  it('draws no rule on the edge of a row', () => {
    const cells = megaCells({
      label: 'M',
      columns: 2,
      divided: true,
      children: [cell('a'), cell('b'), cell('c'), cell('d')]
    });

    expect(cells.map((placed) => placed.divided)).toEqual([
      false,
      true,
      false,
      true
    ]);
  });

  it('starts a new row for a cell that no longer fits', () => {
    const cells = megaCells({
      label: 'M',
      columns: 3,
      divided: true,
      children: [cell('a', { span: 2 }), cell('b', { span: 2 }), cell('c')]
    });

    expect(cells.map((placed) => placed.divided)).toEqual([false, false, true]);
  });

  it('lets a single cell ask for a rule, or refuse one', () => {
    const cells = megaCells({
      label: 'M',
      columns: 3,
      children: [cell('a'), cell('b', { divided: true }), cell('c')]
    });

    expect(cells.map((placed) => placed.divided)).toEqual([false, true, false]);
    expect(
      megaCells({
        label: 'M',
        columns: 2,
        divided: true,
        children: [cell('a'), cell('b', { divided: false })]
      })[1]?.divided
    ).toBe(false);
  });

  it('keeps a span within the panel', () => {
    expect(
      megaCells({
        label: 'M',
        columns: 2,
        children: [cell('a', { span: 9 })]
      })[0]?.span
    ).toBe(2);
  });
});

describe('sections with menus', () => {
  const sources = [
    { prefix: '/v1', repo: 'a', version: 'v1' },
    { prefix: '', repo: 'a', version: 'v2' }
  ];
  const sections = [
    {
      label: 'Reference',
      children: [
        { label: 'API', to: '/api' },
        { label: 'New', to: '/new' }
      ]
    }
  ];

  it('marks the entry whose menu holds the page', () => {
    expect(currentSection(sections, '/api/users')?.label).toBe('Reference');
    expect(currentSection(sections, '/other')).toBeUndefined();
  });

  it('moves nested links to the edition being read', () => {
    const [entry] = sectionsForPath(sections, sources, '/v1/api');

    expect(entry?.children?.map((child) => child.to)).toEqual([
      '/v1/api',
      '/v1/new'
    ]);
  });

  it('drops the nested links an edition does not have', () => {
    const moved = sectionsForPath(sections, sources, '/v1/api');
    const [entry] = sectionsInEdition(moved, sources, '/v1/api', [
      { path: '/v1/api' }
    ]);

    expect(entry?.children?.map((child) => child.to)).toEqual(['/v1/api']);
  });

  it('drops a menu with nothing left in it', () => {
    const moved = sectionsForPath(sections, sources, '/v1/api');

    expect(
      sectionsInEdition(moved, sources, '/v1/api', [{ path: '/v1/other' }])
    ).toEqual([]);
  });
});
