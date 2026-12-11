import { llmsPages } from '../utils/llms-pages';
// Imported by path, not auto-import: app/ belongs to the Vue app, and Nitro
// does not see its utils. The defaults have to come from the same file the
// pages use, or the two descriptions drift apart.
import { duxtDefaults, mergeDuxtConfig } from '../../app/utils/duxt-config';
import { duxtMarkdownPath } from '../../app/utils/locale-path';
import { resolveServerTexts } from '../utils/duxt-server-text';
import { duxtPublicOrigin } from '../utils/public-origin';

/**
 * llms.txt — the site's own map, for a model reading it.
 *
 * The convention (llmstxt.org) is a Markdown index: an H1 with the site name,
 * a blockquote summary, then linked sections. It is generated from the same
 * collection the pages render from, so it cannot drift from what is published.
 */
export default defineEventHandler(async (event) => {
  const appConfig = useAppConfig() as { duxt?: Partial<DuxtConfig> };
  // Resolved here because Nitro has no i18n: without it the description is
  // printed as the translation key it is.
  const duxt = resolveServerTexts(
    mergeDuxtConfig(appConfig.duxt, duxtDefaults)
  );

  // Every collection the manifest names, not just `docs`: a versioned site
  // has none by that name, and llms.txt is the whole site's index.
  const pages = await llmsPages(event, duxt.resolvedSources);

  const origin = duxtPublicOrigin(event);

  const line = (page: (typeof pages)[number]) =>
    `- [${page.title ?? page.path}](${origin}${duxtMarkdownPath(page.path)})` +
    (page.description ? `: ${page.description}` : '');
  const listed = pages
    .filter((page) => page.path)
    .sort((a, b) => a.path!.localeCompare(b.path!));

  // ONE SECTION PER EDITION on a site that groups its sources as editions
  // (#198), in the order the site declares them: a model reading this index
  // should not take the PHP and the Go page of one topic for two answers. A
  // page of no edition stays under "Pages", which is the whole index on every
  // site without editions.
  const editions = duxt.editions?.items ?? [];
  const grouped = editions.length > 1;
  const sections = grouped
    ? [
        {
          title: 'Pages',
          pages: listed.filter((page) => !page.duxtSource?.edition)
        },
        ...editions.map((item) => ({
          title: textOf(item.label) ?? item.source,
          pages: listed.filter(
            (page) => page.duxtSource?.edition === item.source
          )
        }))
      ]
    : [{ title: 'Pages', pages: listed }];

  const lines = [
    `# ${duxt.title}`,
    '',
    `> ${duxt.landing?.description ?? 'Documentation.'}`,
    '',
    ...sections
      .filter(
        (section, index) => section.pages.length || (!grouped && index === 0)
      )
      .flatMap((section) => [
        `## ${section.title}`,
        '',
        ...section.pages.map(line),
        ''
      ])
  ];

  setHeader(event, 'content-type', 'text/plain; charset=utf-8');
  return lines.join('\n');
});

/** An edition's label, which may be one string or one per locale. */
function textOf(label: string | Record<string, string> | undefined) {
  if (typeof label === 'string') return label;
  return label ? Object.values(label)[0] : undefined;
}
