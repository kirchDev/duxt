import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readShowcase } from '../showcase/entries.ts';

it('loads both a host entry and a separate site on a path, and rejects a misplaced entry', () => {
  const sites = mkdtempSync(join(tmpdir(), 'showcase-'));
  const entry = {
    name: 'Example',
    description: 'Public documentation',
    category: 'library',
    official: true,
    operators: ['example'],
    packages: [],
    verified: { duxt: 'meta-tag', operator: 'meta-tag', at: '2026-12-13' },
    added: '2026-12-13'
  };
  const write = (folder: string, website: string) => {
    const directory = join(sites, folder);
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, 'site.json'),
      JSON.stringify({ ...entry, website })
    );
  };
  try {
    write('example.com', 'https://example.com');
    write('example.com/docs', 'https://example.com/docs');
    expect(readShowcase(sites).map(({ website }) => website)).toEqual([
      'https://example.com',
      'https://example.com/docs'
    ]);
    write('example.com/wiki', 'https://example.com/docs');
    expect(() => readShowcase(sites)).toThrow(
      'example.com/wiki does not match'
    );
  } finally {
    rmSync(sites, { recursive: true });
  }
});
