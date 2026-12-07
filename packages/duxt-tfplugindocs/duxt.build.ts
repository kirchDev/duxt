import type { DuxtBuildContribution } from '@kirchdev/duxt/integration';
import { normaliseTfplugindocsPage } from './build/tfplugindocs/flavor';

export default {
  sourceFlavors: { tfplugindocs: { normalise: normaliseTfplugindocsPage } },
  // The frontmatter tfplugindocs writes, kept on the page so the flavor can
  // read it: the Registry's title, and the category and subcategory it groups by.
  pageSchema: (z) => ({
    page_title: z.string().optional(),
    subcategory: z.string().optional(),
    category: z.string().optional()
  })
} satisfies DuxtBuildContribution;
