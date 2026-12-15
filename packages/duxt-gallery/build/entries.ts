import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import type { GalleryConfig } from '../app/types/gallery.ts';
import { websiteKind } from '../app/utils/gallery-messages.ts';
import { folderForWebsite } from './website.ts';

export const previewName = 'preview.webp';
export const maxPreviewBytes = 350 * 1024;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function nonblank(max: number) {
  return z
    .string()
    .refine(
      (value) => /\S/.test(value) && [...value].length <= max,
      `Use 1 to ${max} characters.`
    );
}

const entrySchema = z.object({
  kind: z.string().regex(slug),
  name: nonblank(80),
  description: nonblank(160),
  added: z.iso.date(),
  website: z.string().max(500).optional(),
  category: z.string().optional(),
  official: z.boolean().optional(),
  packages: z
    .array(z.string().trim().min(1))
    .default([])
    .refine(
      (values) => new Set(values).size === values.length,
      'Package identifiers must be unique.'
    ),
  previewAlt: nonblank(160).optional()
});

export type GalleryEntryFields = z.output<typeof entrySchema>;

type LoadOptions = Pick<GalleryConfig, 'kinds' | 'categories' | 'entryFile'>;

function definedIds<T extends { id: string }>(
  label: string,
  values: readonly T[]
) {
  const map = new Map<string, T>();
  for (const value of values) {
    if (!slug.test(value.id) || map.has(value.id)) {
      throw new Error(`Invalid or duplicate gallery ${label} id: ${value.id}.`);
    }
    map.set(value.id, value);
  }
  return map;
}

async function* findEntries(
  directory: string,
  filename: string
): AsyncGenerator<string> {
  for (const child of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, child.name);
    if (child.name === filename) {
      if (!child.isFile()) throw new Error(`${path} must be a regular file.`);
      yield path;
    } else if (child.isDirectory()) {
      yield* findEntries(path, filename);
    }
  }
}

async function validatePreview(path: string) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.size > maxPreviewBytes) {
      throw new Error('Expected a regular WebP file under 350 KiB.');
    }
    const image = sharp(await readFile(path));
    const { format, width, height, pageHeight } = await image.metadata();
    if (format !== 'webp' || width * 9 !== (pageHeight ?? height) * 16) {
      throw new Error('Expected a 16:9 WebP preview.');
    }
    await image.resize(1, 1).toBuffer();
  } catch (error) {
    throw new Error(`${path}: ${(error as Error).message}`, { cause: error });
  }
}

export async function loadGallery(directory: string, options: LoadOptions) {
  const kinds = definedIds('kind', options.kinds ?? [websiteKind]);
  const categories = definedIds('category', options.categories ?? []);
  const filename = options.entryFile ?? 'entry.json';
  if (
    basename(filename) !== filename ||
    !/^[a-z0-9][a-z0-9_.-]*\.json$/i.test(filename)
  ) {
    throw new Error('gallery.entryFile must be a JSON filename.');
  }
  const entries: {
    entry: GalleryEntryFields & { id: string };
    preview: string;
  }[] = [];
  const root = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!root) return entries;
  if (!root.isDirectory()) throw new Error(`${directory} must be a directory.`);

  for await (const file of findEntries(directory, filename)) {
    const folder = dirname(file);
    const id = relative(directory, folder).split(sep).join('/');
    let entry: GalleryEntryFields;
    try {
      entry = entrySchema.parse(JSON.parse(await readFile(file, 'utf8')));
      const kind = kinds.get(entry.kind);
      if (!kind) throw new Error(`Unknown kind ${entry.kind}.`);
      if (entry.category !== undefined && !categories.has(entry.category)) {
        throw new Error(`Unknown category ${entry.category}.`);
      }
      if (kind.requiresWebsite && entry.website === undefined) {
        throw new Error(`Kind ${entry.kind} requires a website.`);
      }
      if (entry.website !== undefined) {
        const expected = folderForWebsite(entry.website);
        if (id !== expected)
          throw new Error(`Expected website folder ${expected}.`);
      } else {
        const [prefix, name, extra] = id.split('/');
        if (
          prefix !== entry.kind ||
          !name ||
          !slug.test(name) ||
          extra !== undefined
        ) {
          throw new Error(`Expected a ${entry.kind}/<slug> folder.`);
        }
      }
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`, { cause: error });
    }
    const preview = join(folder, previewName);
    await validatePreview(preview);
    entries.push({ entry: { id, ...entry }, preview });
  }
  return entries.sort((a, b) => a.entry.id.localeCompare(b.entry.id));
}
