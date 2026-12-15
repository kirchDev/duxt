import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import { folderForWebsite } from '../../../packages/duxt-gallery/build/website.ts';
import schema from './site.schema.json' with { type: 'json' };

export { folderForWebsite };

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
  kind: 'website';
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
  return { ...value, kind: 'website' };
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
    let entry: SiteEntry;
    try {
      entry = parseSiteEntry(JSON.parse(readFileSync(file, 'utf8')));
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`, { cause: error });
    }
    const expected = folderForWebsite(entry.website);
    if (folder !== expected)
      throw new Error(
        `${folder} does not match the website folder ${expected}.`
      );
    return entry;
  }).sort((left, right) => left.website.localeCompare(right.website));
}

export function assertShowcaseReady() {
  if (existsSync(new URL(`../../../${captureRequest}`, import.meta.url))) {
    throw new Error('The showcase draft still needs its approved screenshot.');
  }
  readShowcase();
}
