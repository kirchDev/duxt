import type { DuxtBuildContribution } from './build/config/duxt-contributions';
import { changelogSectionType } from './build/sections/sections-changelog';

export default {
  pageTypes: {
    docs: { layout: 'docs', template: 'DuxtDocsPage' },
    comparison: { layout: 'docs', template: 'DuxtComparisonPage' },
    changelog: { layout: 'changelog', template: 'DuxtGeneratedPage' }
  },
  sectionTypes: { changelog: changelogSectionType }
} satisfies DuxtBuildContribution;
