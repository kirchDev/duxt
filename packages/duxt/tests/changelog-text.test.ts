import { describe, expect, it } from 'vitest';
import { changelogText } from '../build/sections/changelog-text';
import { changelogSectionType } from '../build/sections/sections-changelog';
import { duxtSectionInput } from '../build/sections/sections-resolve';

describe('changelogText', () => {
  it('writes a placeholder in angle brackets as text', () => {
    expect(changelogText('* read <name>-vX.Y.Z tags')).toBe(
      '* read &lt;name>-vX.Y.Z tags'
    );
    expect(changelogText('a <Foo bar="1"/> and </baz>')).toBe(
      'a &lt;Foo bar="1"/> and &lt;/baz>'
    );
  });

  it('keeps HTML elements, autolinks and comparisons as they are', () => {
    const kept =
      'line<br>\n<details><summary>More</summary></details>\n' +
      '<https://example.com> and a < b';
    expect(changelogText(kept)).toBe(kept);
  });

  it('leaves code spans and fences alone', () => {
    expect(changelogText('use `<name>` or ``a `<x>` b`` but <y>')).toBe(
      'use `<name>` or ``a `<x>` b`` but &lt;y>'
    );
    const fenced = '```ts\nconst a = <name>1;\n```\n<z>';
    expect(changelogText(fenced)).toBe(
      '```ts\nconst a = <name>1;\n```\n&lt;z>'
    );
  });

  it('reaches the pages the changelog type writes', () => {
    const pages = changelogSectionType.parse(
      duxtSectionInput(
        'CHANGELOG.md',
        '# Changelog\n\n## 0.22.0 (2026-12-13)\n\n### Features\n\n* read <name>-vX.Y.Z tags\n'
      ),
      { label: 'Releases', prefix: '/releases', options: {} }
    );
    const body = pages.map((page) => page.body).join('\n');
    expect(body).toContain('read &lt;name>-vX.Y.Z tags');
    expect(body).not.toMatch(/(?<!&lt;)<name>/);
  });
});
