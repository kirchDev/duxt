import { z } from 'zod';
import {
  DUXT_PAGE_MAX,
  DUXT_PAGE_SIZE,
  duxtBadCursor,
  duxtExcerpt,
  duxtLocaleSetup,
  duxtMcpEvent,
  duxtPageLine,
  duxtScope,
  duxtScopedPage,
  duxtEditionSources,
  duxtSources,
  duxtUnknownEdition,
  duxtUnknownScope,
  duxtValidCursor
} from '../../utils/mcp-docs';

/**
 * Search, so a model does not have to read every page to find one.
 *
 * THE BODY, not only the title and the description. A LIKE over those two
 * found "Deploying" and missed every page that merely explains deployment,
 * which is most of them — a search matching only what is already in the table
 * of contents tells an agent nothing `list_pages` had not.
 *
 * Matched in JavaScript rather than in SQL, and that is the trade written
 * down: SQLite's LIKE is case-insensitive for ASCII ONLY, so a German page
 * searched for "übersicht" matched nothing at all, and the excerpt needs the
 * body in hand regardless. The scope is what keeps the cost bounded — an agent
 * that names a version pays for that version.
 */
export default defineMcpTool({
  name: 'search_docs',
  title: 'Search the documentation',
  description:
    'Find pages whose title, description or Markdown contains a term, with an ' +
    'excerpt around the first match. Scope with a prefix from `list_versions`.',
  annotations: { readOnlyHint: true },

  inputSchema: {
    query: z.string().min(1).describe('What to look for'),
    prefix: z
      .string()
      .optional()
      .describe(
        'URL prefix from `list_versions`, for example /app or /de/app. ' +
          'Omit to search every version in the default language.'
      ),
    limit: z
      .number()
      .int()
      .min(1)
      .max(DUXT_PAGE_MAX)
      .default(DUXT_PAGE_SIZE)
      .describe(`How many results to return, at most ${DUXT_PAGE_MAX}`),
    edition: z
      .string()
      .optional()
      .describe(
        'On a site with editions (the same documentation for another language ' +
          'or stack), keep to one: its slug, for example php or go. ' +
          'Omit for every edition.'
      ),
    cursor: z
      .string()
      .optional()
      .describe('`nextCursor` from a previous call, to continue the results')
  },

  async handler({ query, prefix, limit, edition, cursor }, extra) {
    if (cursor && !duxtValidCursor(cursor)) return duxtBadCursor(cursor);

    const event = duxtMcpEvent();
    const setup = duxtLocaleSetup(event);
    const all = duxtSources();
    const pool = duxtEditionSources(all, edition);
    if (!pool) return duxtUnknownEdition(edition!, all);
    const scope = duxtScope(prefix, pool, setup);
    if (!scope) return duxtUnknownScope(prefix!);

    const { items, nextCursor } = await duxtScopedPage(
      event,
      scope,
      setup,
      limit,
      cursor,
      query.toLowerCase(),
      extra.signal
    );

    if (!items.length)
      return {
        content: [
          {
            type: 'text',
            text: `Nothing matches "${query}" under ${scope.prefix}.`
          }
        ]
      };

    const listing = items.flatMap((page) => {
      const excerpt = duxtExcerpt(page.rawbody, query);

      return excerpt
        ? [duxtPageLine(page), `  ${excerpt}`]
        : [duxtPageLine(page)];
    });

    if (nextCursor) listing.push('', `nextCursor: ${nextCursor}`);

    return { content: [{ type: 'text', text: listing.join('\n') }] };
  }
});
