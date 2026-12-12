/**
 * The mobile sheet's navigation: the navbar entries, and the sections no entry
 * stands for.
 *
 * The desktop header shows the navbar links; the sections sit in the sidebar
 * head beside the tree they switch. On a phone the sheet carries both, and an
 * entry that stands for the documentation is a link to it, as it is in the
 * navbar. Hanging the sections under it as a level of their own put a second
 * copy of the documentation's tree in the menu: the reader picked "Docs" and
 * got a list instead of the docs. On a documentation page the sheet already
 * shows the reader's scope — the tree and the section picker — so every
 * section stays one tap away there.
 *
 * Pure and here rather than inline in the component, because the interesting
 * part is what happens when no entry stands for a section — and a section that
 * silently reaches no list at all is unreachable on a phone.
 */
import { menuAnchor } from './navigation-menu';
import { areaForPath } from './section-scope';

/** The navbar as written, plus the sections no entry stands for. */
export interface DuxtSheetNavigation {
  entries: readonly DuxtReadonlyLink[];
  /**
   * Sections left over.
   *
   * Empty on the ordinary site, where an entry stands for them. A consumer who
   * replaces `navigation` wholesale — `mergeDuxtConfig` REPLACES an array — may
   * leave no entry that does, and the sheet then renders these as their own
   * block. Dropping them instead would take the whole documentation off the
   * phone.
   */
  sections: DuxtReadonlySection[];
}

/**
 * The entry that stands for the documentation: the first with neither a `to`
 * nor children of its own (see `DuxtHeader.linkTarget`). An entry with a menu
 * of its own is that menu, not the documentation.
 */
function standsForDocs(entry: DuxtReadonlyLink) {
  return !entry.to && !entry.children?.length;
}

/**
 * And the entry that stands for ANOTHER AREA: the one pointing at that area's
 * own root, which is where a reader lands on that area's tree.
 */
const standsForArea = (entry: DuxtReadonlyLink, area: string) =>
  Boolean(area) && entry.to === area;

export function buildSheetNavigation(
  navigation: readonly DuxtReadonlyLink[] | undefined,
  sections: readonly DuxtReadonlySection[] | undefined,
  sources: readonly { prefix: string; generated?: unknown }[] = []
): DuxtSheetNavigation {
  const entries = navigation ?? [];
  const orphans: DuxtReadonlySection[] = [];

  for (const section of sections ?? []) {
    const anchor = menuAnchor(section);
    const area = anchor ? areaForPath(anchor, sources) : '';
    const covered = entries.some((entry) =>
      area ? standsForArea(entry, area) : standsForDocs(entry)
    );
    if (!covered) orphans.push(section);
  }

  return { entries, sections: orphans };
}
