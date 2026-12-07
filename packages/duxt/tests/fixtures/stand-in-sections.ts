import type {
  DuxtBuildContribution,
  readDuxtContributions
} from '../../build/config/duxt-contributions';
import type {
  DuxtSectionInput,
  DuxtSectionType
} from '../../build/sections/sections-resolve';

/**
 * Stand-ins for the section types `@kirchdev/duxt-api-reference` registers,
 * under the same keys and with the same policies (#129).
 *
 * The core's registry, manifest, version, search and compatibility logic is
 * generic, and these suites exercise it with sections shaped like the ones
 * real sites declare. The formats themselves are tested in their package; the
 * core cannot depend on it (the package depends on the core), so these keep
 * the shapes and drop the parsers.
 *
 * `openapi` reads `{ "paths": { "/one": {}, "/two": { "missing": true } } }`:
 * one page per path, one warning per `missing` path.
 */
const spec: DuxtSectionType = {
  parse: (input, context) => {
    const paths = (
      JSON.parse(input.text()) as {
        paths?: Record<string, { missing?: boolean }>;
      }
    ).paths;
    return Object.entries(paths ?? {}).map(([path, operation]) => {
      if (operation.missing) context.warn?.(`${path}: a reference is missing`);
      return { file: `${path.slice(1)}.md`, body: `# ${path}\n` };
    });
  },
  versioning: 'per-version',
  localisation: 'per-locale',
  layout: 'reference',
  pageType: 'reference',
  icon: 'lucide:plug'
};

const collection: DuxtSectionType = {
  parse: (input: DuxtSectionInput) =>
    input.files().map((file) => ({ file, body: `# ${file}\n` })),
  input: 'directory',
  versioning: 'per-version',
  localisation: 'per-locale',
  layout: 'reference',
  pageType: 'reference',
  icon: 'lucide:send'
};

export const standInSectionTypes = { openapi: spec, bruno: collection };

/**
 * `vi.mock` factory body for `build/config/duxt-contributions`: the real
 * module, with the stand-ins and their page type added to what the core
 * layer's own `duxt.build.ts` contributes.
 */
export function withStandInSections(actual: {
  readDuxtContributions: typeof readDuxtContributions;
}) {
  return {
    ...actual,
    readDuxtContributions: (dirs: string[]): DuxtBuildContribution => {
      const read = actual.readDuxtContributions(dirs);
      return {
        ...read,
        pageTypes: {
          reference: { layout: 'reference', template: 'DuxtGeneratedPage' },
          ...read.pageTypes
        },
        sectionTypes: { ...standInSectionTypes, ...read.sectionTypes }
      };
    }
  };
}
