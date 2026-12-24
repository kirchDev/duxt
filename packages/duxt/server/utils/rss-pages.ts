import { queryCollection } from '@nuxt/content/nitro';
import type { H3Event } from 'h3';
import { isNavigationMeta } from '../../build/content/navigation-meta';
import { sameLanguage } from '../../app/utils/locale-script';
import { duxtPublicPages } from './llms-pages';
import {
  duxtLocaleSetup,
  duxtPublicPath,
  duxtRetiredPath,
  duxtSources
} from './mcp-docs';

export async function duxtFeedItems(event: H3Event) {
  const { duxt } = useAppConfig() as { duxt?: Partial<DuxtConfig> };
  const section = duxt?.feed?.path;
  if (!section) return [];

  const setup = duxtLocaleSetup(event);
  // A feed link must select the translation even on a host that only serves files.
  const permalinks =
    setup.strategy === 'no_prefix'
      ? { ...setup, strategy: 'prefix_except_default' }
      : setup;
  const sources = duxtSources();
  const pages = await duxtPublicPages(
    permalinks,
    sources,
    sources.filter((source) => source.isDefault),
    async (collection) => {
      const rows = await queryCollection(
        event,
        collection as Parameters<typeof queryCollection>[1]
      )
        .select('path', 'title', 'description', 'date', 'lastUpdated')
        .all();
      return rows.filter((row) => row.path?.startsWith(section));
    }
  );

  return pages
    .filter((page) => {
      const { contentPath, duxtLocale } = page;
      if (isNavigationMeta(contentPath) || contentPath === section)
        return false;
      if (duxtRetiredPath(contentPath, duxtLocale, setup)) return false;

      // Fallback copies in another language and the default locale's
      // unprefixed alias would repeat an article already in the feed.
      const sourceLocale = page.duxtSource?.locale ?? setup.defaultLocale;
      return (
        (sourceLocale && duxtLocale
          ? sameLanguage(sourceLocale, duxtLocale)
          : sourceLocale === duxtLocale) &&
        page.path === duxtPublicPath(contentPath, duxtLocale, permalinks)
      );
    })
    .map((page) => ({
      path: page.path,
      title: page.title ?? page.contentPath,
      description: page.description,
      date: page.date ?? page.lastUpdated
    }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
