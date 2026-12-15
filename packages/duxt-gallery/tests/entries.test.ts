import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { loadGallery } from '../build/entries.ts';

const kinds = [
  { id: 'tool', label: 'Tool', icon: 'lucide:wrench' },
  {
    id: 'docs',
    label: 'Documentation',
    icon: 'lucide:book-open',
    requiresWebsite: true
  }
];

it('loads a tool without a website and a documentation site on a path', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'duxt-gallery-'));
  try {
    const preview = await sharp({
      create: { width: 16, height: 9, channels: 3, background: 'white' }
    })
      .webp()
      .toBuffer();
    const entries = {
      'tool/hammer': { kind: 'tool', name: 'Hammer', internal: 'private' },
      'example.org/manual': {
        kind: 'docs',
        name: 'Manual',
        website: 'https://example.org/manual'
      }
    };
    for (const [id, entry] of Object.entries(entries)) {
      const folder = join(directory, id);
      await mkdir(folder, { recursive: true });
      await writeFile(
        join(folder, 'entry.json'),
        JSON.stringify({
          description: 'An example entry',
          added: '2026-12-15',
          ...entry
        })
      );
      await writeFile(join(folder, 'preview.webp'), preview);
    }
    const gallery = await loadGallery(directory, { kinds });
    expect(gallery.map(({ entry }) => entry)).toEqual([
      {
        id: 'example.org/manual',
        kind: 'docs',
        name: 'Manual',
        website: 'https://example.org/manual',
        description: 'An example entry',
        added: '2026-12-15',
        packages: []
      },
      {
        id: 'tool/hammer',
        kind: 'tool',
        name: 'Hammer',
        description: 'An example entry',
        added: '2026-12-15',
        packages: []
      }
    ]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('rejects a preview that is WebP but has the wrong aspect ratio', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'duxt-gallery-'));
  try {
    const folder = join(directory, 'tool', 'hammer');
    const preview = join(folder, 'preview.webp');
    await mkdir(folder, { recursive: true });
    await writeFile(
      join(folder, 'entry.json'),
      JSON.stringify({
        kind: 'tool',
        name: 'Hammer',
        description: 'An example entry',
        added: '2026-12-15'
      })
    );
    await sharp({
      create: { width: 16, height: 16, channels: 3, background: 'white' }
    })
      .webp()
      .toFile(preview);
    await expect(loadGallery(directory, { kinds })).rejects.toThrow(
      `${preview}: Expected a 16:9 WebP preview`
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
