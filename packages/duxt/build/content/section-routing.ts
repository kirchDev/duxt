import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { splitLocalePath } from '../../app/utils/locale-path';
import { sameLanguage } from '../../app/utils/locale-script';

export interface SectionRouting {
  sectionTargets: Record<string, string>;
  sectionLocales: string[];
  sectionDefaultLocale?: string;
}

const receipt = (root: string) => join(root, '.data/duxt/section-routing.json');

/** The accepted route table is also available to the report run outside Nuxt. */
export function writeSectionRouting(root: string, routing: SectionRouting) {
  const { sectionTargets, sectionLocales, sectionDefaultLocale } = routing;
  const file = receipt(root);
  mkdirSync(dirname(file), { recursive: true });
  const pending = `${file}.${randomUUID()}.tmp`;
  writeFileSync(
    pending,
    JSON.stringify({ sectionTargets, sectionLocales, sectionDefaultLocale })
  );
  renameSync(pending, file);
}

export function readSectionRouting(root: string): SectionRouting {
  try {
    return JSON.parse(readFileSync(receipt(root), 'utf8')) as SectionRouting;
  } catch {
    return { sectionTargets: {}, sectionLocales: [] };
  }
}

/** Project accepted public redirects to the content paths in each collection. */
export function sectionTargetsByCollection(
  { sectionTargets, sectionLocales, sectionDefaultLocale }: SectionRouting,
  sources: readonly {
    collection: string;
    locale?: string;
    isDefaultLocale?: boolean;
  }[]
) {
  const views = new Map<string | undefined, Record<string, string>>();
  for (const [from, to] of Object.entries(sectionTargets)) {
    const { locale, path } = splitLocalePath(from, sectionLocales);
    const view = views.get(locale) ?? {};
    view[path] = splitLocalePath(to, sectionLocales).path;
    views.set(locale, view);
  }
  return new Map(
    sources.map(({ collection, locale, isDefaultLocale }) => {
      const requested = isDefaultLocale ? sectionDefaultLocale : locale;
      const code = sectionLocales.includes(requested ?? '')
        ? requested
        : isDefaultLocale || !requested
          ? undefined
          : sectionLocales.find((item) => sameLanguage(item, requested));
      return [collection, views.get(code) ?? {}] as const;
    })
  );
}
