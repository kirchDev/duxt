import type { DuxtBuildContribution } from '@kirchdev/duxt/integration';
import { openapiSectionType } from './build/openapi/section';
import { brunoSectionType } from './build/bruno/section';

export default {
  pageTypes: {
    reference: { layout: 'reference', template: 'DuxtGeneratedPage' }
  },
  sectionTypes: { openapi: openapiSectionType, bruno: brunoSectionType }
} satisfies DuxtBuildContribution;
