import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normaliseTfplugindocsPage } from '../build/tfplugindocs/flavor';

describe('normaliseTfplugindocsPage', () => {
  it('takes a resource name from its H1 rather than the Registry title', () => {
    const page = {
      title: 'linear_team (Resource)',
      page_title: 'linear_team Resource - terraform-provider-linear',
      subcategory: 'People'
    };

    normaliseTfplugindocsPage(page, 'docs/resources/team.md');

    expect(page).toMatchObject({
      title: 'linear_team',
      category: 'resources',
      navigationRank: 3,
      navigationGroup: 'People'
    });
  });

  it('falls back through page_title to the file name', () => {
    const registry: Record<string, unknown> = {
      page_title: 'linear_team Data Source - terraform-provider-linear'
    };
    normaliseTfplugindocsPage(registry, 'docs/data-sources/team.md');
    expect(registry.title).toBe('linear_team');

    const unnamed: Record<string, unknown> = {};
    normaliseTfplugindocsPage(unnamed, 'docs/future-things/an-example.md');
    expect(unnamed).toMatchObject({
      title: 'an-example',
      category: 'future-things'
    });
  });

  it('makes the provider index the overview in navigation without changing its page title', () => {
    const page = { title: 'Linear Provider (Provider)' };
    normaliseTfplugindocsPage(page, 'docs/index.md');

    expect(page).toMatchObject({ title: 'Linear Provider', category: 'index' });
  });

  it('normalises the committed generator fixture, including an unknown category', () => {
    const fixture = (relative: string) =>
      readFileSync(join('tests/fixtures/tfplugindocs/docs', relative), 'utf8');
    const pageFrom = (relative: string) => {
      const markdown = fixture(relative);
      return {
        title: markdown.match(/^# (.+)$/m)?.[1],
        page_title: markdown.match(/^page_title: "(.+)"$/m)?.[1]
      };
    };

    const resource = pageFrom('resources/team.md');
    normaliseTfplugindocsPage(resource, `docs/resources/team.md`);
    expect(resource).toMatchObject({
      title: 'linear_team',
      category: 'resources'
    });

    const unknown = pageFrom('future-things/an-example.md');
    normaliseTfplugindocsPage(unknown, `docs/future-things/an-example.md`);
    expect(unknown).toMatchObject({
      title: 'an_example',
      category: 'future-things'
    });
  });
});
