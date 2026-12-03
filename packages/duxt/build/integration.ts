/**
 * @kirchdev/duxt/integration — the helpers an integration layer builds on.
 *
 * Stable public surface: what `@kirchdev/duxt-api-reference`,
 * `@kirchdev/duxt-tfplugindocs` and `@kirchdev/duxt-wiki` import, and what any
 * other layer may. Removing or changing an export is a breaking change.
 * Build-only: runtime UI uses Nuxt's component and composable surface, never
 * this module.
 */
export type {
  DuxtBuildContribution,
  DuxtSourceFlavorDefinition
} from './config/duxt-contributions';
export { readDuxtBuildConfig } from './config/duxt-app-config';
export { addRuntimeGrammars } from './content/runtime-grammars';
export { frontmatterBlock } from './content/frontmatter';
export { firstLine, pageOrder, urlSegment } from './sections/section-markdown';
export type {
  DuxtSectionContext,
  DuxtSectionInput,
  DuxtSectionOptions,
  DuxtSectionPage,
  DuxtSectionType
} from './sections/sections-resolve';
export { duxtManifest, duxtSectionTypes } from './sections/sections-resolve';
export {
  diskSectionInput,
  sectionArtefactExists
} from './sections/section-input';
export { repositoryRoot } from './sources/repository-root';
export { resolveLatestRefs } from './sources/sources-git';
export { readContentCache } from './content/content-cache';
export { writeReportNotes } from './cli/report-notes';
export { linkWarnings, walk } from './cli/validate-report';
