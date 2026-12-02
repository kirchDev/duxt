/**
 * Synced tab groups: `::code-group{sync="os"}` and every other group with the
 * same key switch together, on the page and across pages, and the browser
 * remembers the label that was picked.
 *
 * LOCAL STORAGE, NOT A COOKIE. The choice stays in the browser and is never
 * sent anywhere — and a cookie would not have bought the first paint anyway:
 * a prerendered page is the same file for every reader, so the server cannot
 * render anyone's choice into it. What does buy it is `duxtTabSyncBoot`, run
 * inline at the end of the body, BEFORE the app hydrates: it moves every synced
 * group's selection in the markup itself, and the components then read the same
 * storage while hydrating, so Vue finds exactly the DOM it would have rendered.
 * No flash of the default tab, and no hydration mismatch.
 *
 * THE MARKUP CONTRACT the boot script relies on, rendered by every group:
 *
 * - `data-duxt-tabs` on the group's root, on EVERY group, synced or not — it is
 *   what scopes a choice to the nearest group when one nests in another;
 * - `data-duxt-sync="<key>"` beside it on a synced group;
 * - `data-duxt-tab-choice="<label>"` on each control and
 *   `data-duxt-tab-panel="<label>"` on each panel;
 * - `data-duxt-selected` on the selected control and the selected panel.
 *
 * A selected and an unselected control differ ONLY in their state attributes,
 * so moving the selection is swapping those attributes between two elements —
 * nothing here has to know what a pill or an underline looks like.
 */

/** The one storage entry: `{ "<key>": "<label>" }`. */
export const duxtTabSyncStorageKey = 'duxt-tabs';

/** The key `::package-managers` syncs under without the author writing it. */
export const duxtPackageManagerSyncKey = 'pm';

/**
 * Read the stored choices, tolerating anything a reader's storage may hold —
 * another site's value under the same origin, a hand edit, a truncated write.
 * Only string labels under string keys survive.
 */
export function readDuxtTabSync(
  raw: string | null | undefined
): Record<string, string> {
  if (!raw) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  );
}

/**
 * The index of the tab a group shows: the remembered label where the group has
 * it, otherwise its first tab. The same rule the boot script applies to the
 * markup — the two must agree, or hydration would find the other tab.
 */
export function duxtTabIndex(
  labels: readonly string[],
  remembered: string | undefined
): number {
  if (remembered === undefined) return 0;
  const index = labels.indexOf(remembered);
  return index === -1 ? 0 : index;
}

/**
 * Restore every synced group in `doc` to its remembered tab, before hydration.
 *
 * SELF-CONTAINED ON PURPOSE: it is serialised with `Function#toString` into an
 * inline script (`duxtTabSyncScript`), so it may reference nothing outside its
 * own body — no imports, no helpers, no globals but the ones a browser has.
 *
 * It also carries the one migration: the package-manager choice used to be the
 * `duxt-package-manager` cookie. Where storage has no `pm` entry yet, the
 * cookie's value is adopted and the cookie expired, so a reader who picked a
 * manager before keeps it and nothing is sent with their requests any more.
 */
export function duxtTabSyncBoot(doc: Document): void {
  const storageKey = 'duxt-tabs';
  let remembered: Record<string, unknown> = {};

  try {
    const storage = doc.defaultView?.localStorage;
    if (!storage) return;

    const parsed: unknown = JSON.parse(storage.getItem(storageKey) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      remembered = parsed as Record<string, unknown>;

    if (typeof remembered.pm !== 'string') {
      const legacy = /(?:^|;\s*)duxt-package-manager=([^;]*)/.exec(doc.cookie);
      if (legacy?.[1]) {
        remembered.pm = decodeURIComponent(legacy[1]);
        storage.setItem(storageKey, JSON.stringify(remembered));
        doc.cookie = 'duxt-package-manager=; Max-Age=0; Path=/; SameSite=Lax';
      }
    }
  } catch {
    // Storage refused (privacy mode, a sandboxed frame): every group keeps
    // its first tab, which is what the server rendered.
    return;
  }

  const swap = (from: Element, to: Element, names: string[]) => {
    for (const name of names) {
      const a = from.getAttribute(name);
      const b = to.getAttribute(name);
      if (b === null) from.removeAttribute(name);
      else from.setAttribute(name, b);
      if (a === null) to.removeAttribute(name);
      else to.setAttribute(name, a);
    }
  };

  for (const group of Array.from(doc.querySelectorAll('[data-duxt-sync]'))) {
    const label = remembered[group.getAttribute('data-duxt-sync') ?? ''];
    if (typeof label !== 'string') continue;

    const own = (attribute: string) =>
      Array.from(group.querySelectorAll(`[${attribute}]`)).filter(
        (element) => element.closest('[data-duxt-tabs]') === group
      );

    for (const [attribute, names] of [
      [
        'data-duxt-tab-choice',
        [
          'data-duxt-selected',
          'data-state',
          'aria-selected',
          'aria-pressed',
          'tabindex',
          'class'
        ]
      ],
      [
        'data-duxt-tab-panel',
        ['data-duxt-selected', 'data-state', 'hidden', 'style', 'class']
      ]
    ] as const) {
      const elements = own(attribute);
      const target = elements.find(
        (element) => element.getAttribute(attribute) === label
      );
      const current = elements.find((element) =>
        element.hasAttribute('data-duxt-selected')
      );
      if (target && current && target !== current)
        swap(current, target, [...names]);
    }
  }
}

/** The inline script the layer adds at the end of every page's body. */
export function duxtTabSyncScript(): string {
  return `(${duxtTabSyncBoot.toString()})(document);`;
}
