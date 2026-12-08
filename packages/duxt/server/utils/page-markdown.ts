import type { H3Event } from 'h3';
import type { DuxtResolvedSource } from '../../build/sources/sources-resolve';
import { stripFrontmatter } from '../../build/content/frontmatter';
import { terminalText } from '../../build/content/terminal-markdown';
import { comparisonTables } from '../../build/content/comparison-markdown';
import { videoLinks } from '../../build/content/video-markdown';

export interface DuxtMarkdownPage {
  markdown: string;
  path: string;
  source: DuxtResolvedSource;
  locale?: string;
  pageType?: string;
}

declare module 'h3' {
  interface H3EventContext {
    /** One request-bound output adapter; duxt-wiki resolves authored links here. */
    duxtMarkdown?: (page: DuxtMarkdownPage) => Promise<string>;
  }
}

const defaultLocale = (event: H3Event) =>
  (
    useRuntimeConfig(event).public as unknown as {
      i18n?: { defaultLocale?: string };
    }
  ).i18n?.defaultLocale;

/** All machine outputs pass through this seam; authored Content rows stay intact. */
export async function duxtPageMarkdown(
  event: H3Event,
  page: Omit<DuxtMarkdownPage, 'markdown'> & { rawbody?: string }
): Promise<string> {
  const markdown = comparisonTables(
    terminalText(videoLinks(stripFrontmatter(page.rawbody ?? '').trim())),
    () => page.source.locale ?? page.locale ?? defaultLocale(event)
  );
  return event.context.duxtMarkdown
    ? await event.context.duxtMarkdown({
        markdown,
        path: page.path,
        source: page.source,
        locale: page.locale,
        pageType: page.pageType
      })
    : markdown;
}
