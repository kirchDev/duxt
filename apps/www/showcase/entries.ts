import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import { maxPreviewBytes } from './preview.ts';
import schema from './site.schema.json' with { type: 'json' };

export const sitesDirectory = fileURLToPath(
  new URL('./sites/', import.meta.url)
);
export const previewName = 'preview.webp';
export const captureRequest = '.showcase-capture.json';
export const categories = schema.properties.category
  .enum as readonly Category[];

export type Category =
  | 'library'
  | 'framework'
  | 'cli'
  | 'product'
  | 'infrastructure'
  | 'community';

export interface SiteRepository {
  name: string;
  path?: string;
}

export interface SiteEntry {
  name: string;
  website: string;
  description: string;
  category: Category;
  official: boolean;
  repository?: SiteRepository;
  packages: string[];
  declaredPackages?: string[];
  operators: string[];
  verified: {
    duxt: 'repository' | 'meta-tag';
    operator: 'repository-permission' | 'well-known' | 'meta-tag';
    at: string;
  };
  added: string;
  previewAlt?: string;
}

const validate = new Ajv({ allErrors: true }).compile<SiteEntry>(schema);

export function folderForWebsite(website: string): string {
  const match =
    /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z][a-z0-9-]*)(\/[^/?#\\\s]+(?:\/[^/?#\\\s]+)*)?$/.exec(
      website
    );
  const host = match?.[1];
  const url = URL.parse(website);
  if (
    !host ||
    !url ||
    (url.pathname === '/' ? url.origin : url.href) !== website ||
    website !== website.toLowerCase()
  ) {
    throw new Error(
      'Use a lowercase canonical HTTPS website without a port, query, fragment or trailing slash.'
    );
  }

  const path = match?.[2] ?? '';
  const segments = path.slice(1).split('/');
  if (
    host
      .split('.')
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    (path &&
      segments.some(
        (segment) =>
          !/^[a-z0-9._~!$&'()+,;=@%-]+$/.test(segment) ||
          /%(?![\da-f]{2})|%2[ef]|%5c|%00/.test(segment)
      ))
  ) {
    throw new Error(
      'The hostname or path cannot be used as a showcase folder.'
    );
  }
  return host + path;
}

export function parseSiteEntry(value: unknown): SiteEntry {
  if (!validate(value)) {
    throw new Error(
      validate.errors
        ?.map(
          ({ instancePath, message }) => `${instancePath || 'Entry'} ${message}`
        )
        .join(', ')
    );
  }
  folderForWebsite(value.website);
  if (
    value.repository?.path
      ?.split('/')
      .some((segment) => segment === '.' || segment === '..')
  ) {
    throw new Error(
      'The repository path must be relative to the repository root.'
    );
  }
  if (
    !value.repository &&
    (value.verified.duxt === 'repository' ||
      value.verified.operator === 'repository-permission')
  ) {
    throw new Error('Repository proof requires a repository.');
  }
  return value;
}

function* entryFiles(directory: string): Iterable<string> {
  const children = readdirSync(directory, { withFileTypes: true });
  for (const child of children) {
    const path = join(directory, child.name);
    if (child.isDirectory()) yield* entryFiles(path);
    else if (child.name === 'site.json') {
      if (!child.isFile()) throw new Error(`${path} must be a regular file.`);
      yield path;
    }
  }
}

export function readShowcase(directory = sitesDirectory): SiteEntry[] {
  return Array.from(entryFiles(directory), (file) => {
    const folder = relative(directory, file).split(sep).slice(0, -1).join('/');
    const entry = parseSiteEntry(JSON.parse(readFileSync(file, 'utf8')));
    const expected = folderForWebsite(entry.website);
    if (folder !== expected)
      throw new Error(
        `${folder} does not match the website folder ${expected}.`
      );
    return entry;
  }).sort((left, right) => left.website.localeCompare(right.website));
}

export function publishedShowcase() {
  if (existsSync(new URL(`../../../${captureRequest}`, import.meta.url))) {
    throw new Error('The showcase draft still needs its approved screenshot.');
  }
  return readShowcase().map(
    ({
      name,
      website,
      description,
      category,
      official,
      packages,
      added,
      previewAlt
    }) => {
      const preview = `${folderForWebsite(website)}/${previewName}`;
      const image = readFileSync(join(sitesDirectory, preview));
      if (
        image.length < 20 ||
        image.length > maxPreviewBytes ||
        image.toString('ascii', 0, 4) !== 'RIFF' ||
        image.toString('ascii', 8, 12) !== 'WEBP'
      ) {
        throw new Error(`${preview} must be a WebP preview under 350 KiB.`);
      }
      return {
        name,
        website,
        description,
        category,
        official,
        packages,
        added,
        preview,
        previewAlt
      };
    }
  );
}
