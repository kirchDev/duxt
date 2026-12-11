import { describe, expect, it } from 'vitest';
import { buildSheetNavigation } from '../app/utils/sheet-navigation';

const sections = [
  { label: 'Guides', to: '/guides' },
  { label: 'ADR', to: '/adr' }
] as DuxtSection[];

describe('buildSheetNavigation', () => {
  it('keeps the entry that stands for the docs a link, with no sections under it', () => {
    const navigation = [
      { label: 'Docs' },
      { label: 'Credits', to: '/credits' }
    ] as DuxtLink[];
    const { entries, sections: left } = buildSheetNavigation(
      navigation,
      sections
    );

    expect(entries).toEqual(navigation);
    expect(entries[0]?.children).toBeUndefined();
    expect(left).toEqual([]);
  });

  it('leaves the sections to their own block when only a page entry is left', () => {
    const navigation = [{ label: 'Docs', to: '/docs' }] as DuxtLink[];
    const { entries, sections: left } = buildSheetNavigation(
      navigation,
      sections
    );

    expect(entries[0]?.children).toBeUndefined();
    expect(left).toEqual(sections);
  });

  it('does not take an entry with a menu of its own for the docs', () => {
    const navigation = [
      {
        label: 'Resources',
        children: [{ label: 'Nuxt', to: 'https://nuxt.com' }]
      }
    ] as DuxtLink[];
    const { entries, sections: left } = buildSheetNavigation(
      navigation,
      sections
    );

    expect(entries[0]?.children).toHaveLength(1);
    expect(left).toEqual(sections);
  });

  it('does not mutate the config it was handed', () => {
    const navigation = [{ label: 'Docs' }] as DuxtLink[];
    buildSheetNavigation(navigation, sections);

    expect(navigation[0]?.children).toBeUndefined();
  });

  it('hands back the sections when no entry stands for them', () => {
    const { entries, sections: left } = buildSheetNavigation([], sections);

    expect(entries).toEqual([]);
    expect(left).toEqual(sections);
  });

  it('touches nothing when there are no sections', () => {
    const navigation = [{ label: 'Docs' }] as DuxtLink[];
    const { entries, sections: left } = buildSheetNavigation(navigation, []);

    expect(entries[0]?.children).toBeUndefined();
    expect(left).toEqual([]);
  });

  it('survives both sides being absent', () => {
    expect(buildSheetNavigation(undefined, undefined)).toEqual({
      entries: [],
      sections: []
    });
  });
});

describe('a second source', () => {
  const sources = [
    { prefix: '' },
    { prefix: '/demo' },
    { prefix: '/demo/api', generated: { type: 'openapi' } }
  ];

  const navigation = [
    { label: 'Docs' },
    { label: 'Demo API', to: '/demo' },
    { label: 'Credits', to: '/credits' }
  ];

  const sections = [
    { label: 'Guides', to: '/guides' },
    { label: 'Overview', to: '/demo' },
    { label: 'Reference', to: '/demo/api' }
  ];

  it('counts each area as covered by the entry that opens it', () => {
    const sheet = buildSheetNavigation(navigation, sections, sources);

    expect(sheet.entries).toEqual(navigation);
    expect(sheet.sections).toEqual([]);
  });

  it('leaves an area with no entry in the loose block', () => {
    const sheet = buildSheetNavigation([{ label: 'Docs' }], sections, sources);

    expect(sheet.sections.map((section) => section.to)).toEqual([
      '/demo',
      '/demo/api'
    ]);
  });

  it('ignores the areas entirely when no sources are handed in', () => {
    const sheet = buildSheetNavigation(navigation, sections);

    expect(sheet.entries[0]!.children).toBeUndefined();
    expect(sheet.sections).toEqual([]);
  });
});

describe('an area entry that already has a menu', () => {
  const sources = [{ prefix: '/demo' }, { prefix: '' }];
  const menu = {
    label: 'Demo',
    to: '/demo',
    children: [{ label: 'API', to: '/demo/api' }]
  };

  it('keeps the menu as written and leaves no section loose', () => {
    const { entries, sections } = buildSheetNavigation(
      [menu],
      [
        { label: 'Overview', to: '/demo' },
        { label: 'API', to: '/demo/api' },
        { label: 'Wiki', to: '/demo/wiki' }
      ],
      sources
    );

    expect(entries[0]).toEqual(menu);
    expect(sections).toEqual([]);
  });
});
