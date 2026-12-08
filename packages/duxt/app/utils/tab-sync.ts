/**
 * Synced tab groups: `::code-group{sync="os"}` and every other group with the
 * same key switch together, on the page and across pages, and the browser
 * remembers the label that was picked.
 *
 * LOCAL STORAGE, NOT A COOKIE. The choice stays in the browser and is never
 * sent anywhere — and a cookie would not have bought the first paint anyway:
 * a prerendered page is the same file for every reader, so the server cannot
 * render anyone's choice into it. What does buy it is `duxtTabSyncBoot`, run
 * inline in the head and watching the parser, BEFORE a group is painted and
 * before the app hydrates: it moves every synced group's selection in the
 * markup itself as the group arrives, and the components then read the same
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
 * A group may also name a choice per system, `data-duxt-os-macos="<label>"`:
 * shown while the group has no remembered label of its own. The script looks at
 * the reader's system only where `<html>` carries `data-duxt-detect-os`.
 *
 * A selected and an unselected control differ ONLY in their state attributes,
 * so moving the selection is swapping those attributes between two elements —
 * nothing here has to know what a pill or an underline looks like.
 */

import { Fragment, cloneVNode, isVNode, reactive } from 'vue';
import type { InjectionKey, VNode } from 'vue';
import { duxtReaderOs } from './reader-os';

/** The one storage entry: `{ "<key>": "<label>" }`. */
export const duxtTabSyncStorageKey = 'duxt-tabs';

/**
 * The value `::tab-group` hands each of its own `:::tab` children, so a trigger
 * and its panel share one identity by position — see `TabGroup.vue`.
 */
export const duxtTabValueKey: InjectionKey<string | undefined> =
  Symbol('duxt-tab-value');

/** The key `::package-managers` syncs under without the author writing it. */
export const duxtPackageManagerSyncKey = 'pm';

/**
 * Read the stored choices, tolerating anything a reader's storage may hold —
 * another site's value under the same origin, a hand edit, a truncated write.
 * Only string labels under string keys survive.
 *
 * A MAP, NOT AN OBJECT: the key is whatever the author wrote after `sync=`, and
 * an ordinary object answers `__proto__`, `constructor` or `toString` from its
 * prototype — assigning a label there would call a setter and keep nothing.
 */
export function readDuxtTabSync(
  raw: string | null | undefined
): Map<string, string> {
  const picks = new Map<string, string>();
  if (!raw) return picks;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return picks;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return picks;

  // `JSON.parse` makes every key an OWN property, `__proto__` included, and
  // `Object.entries` reads own properties only.
  for (const [key, label] of Object.entries(parsed))
    if (typeof label === 'string') picks.set(key, label);
  return picks;
}

/** The store `useDuxtTabSync` reads and writes: one per app, filled in the browser. */
export interface DuxtTabStore {
  get(key: string): string | undefined;
  /** Remember `label` under `key` and persist every pick. */
  set(key: string, label: string): void;
  /** Take every pick from a stored value — the page's own on load, another window's later. */
  replace(raw: string | null | undefined): void;
}

/**
 * A reactive map of picks persisted as one JSON object in `storage()`.
 *
 * Keys are arbitrary author strings, so they live in a `Map` and are written
 * through `Object.fromEntries`, which defines `__proto__` as an own property
 * rather than assigning it; `JSON.stringify` then writes it like any other key.
 */
export function createDuxtTabStore(
  storage: () => Storage | undefined
): DuxtTabStore {
  const picks = reactive(new Map<string, string>());

  return {
    get: (key) => picks.get(key),
    set(key, label) {
      picks.set(key, label);
      try {
        storage()?.setItem(
          duxtTabSyncStorageKey,
          JSON.stringify(Object.fromEntries(picks))
        );
      } catch {
        // Storage full or refused: the choice still holds on this page.
      }
    },
    replace(raw) {
      const next = readDuxtTabSync(raw);
      // Deleting the entry being visited is safe in a Map iteration.
      for (const key of picks.keys()) if (!next.has(key)) picks.delete(key);
      for (const [key, label] of next) picks.set(key, label);
    }
  };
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
 * The tab a synced group shows, live: `duxtTabIndex`'s rule while a label is
 * remembered under its key, the group's own pick only while none is.
 *
 * The group's own pick does NOT survive a shared choice it lacks: picking
 * Windows elsewhere moves a macOS/Linux group to macOS, even if Linux was
 * picked there before. The boot script would show macOS on the next load, and
 * the page must not show something a reload takes away.
 *
 * It DOES survive among several tabs with the remembered label: two unnamed
 * fences in one language are both `bash`, and the second has to stay
 * selectable after a click stored `bash`. A reload shows the first of them —
 * the label is what is remembered, not which twin.
 */
export function duxtTabActive(
  tabs: readonly { value: string; label: string }[],
  remembered: string | undefined,
  local: string | undefined
): string | undefined {
  const own = tabs.find((tab) => tab.value === local);
  if (remembered === undefined) return own?.value ?? tabs[0]?.value;
  if (own?.label === remembered) return own.value;
  return tabs[
    duxtTabIndex(
      tabs.map((tab) => tab.label),
      remembered
    )
  ]?.value;
}

/**
 * Restore every synced group in `doc` to its remembered tab, before it is
 * first painted and before hydration.
 *
 * RUN FROM THE HEAD, AND WATCHING. A script at the end of the body only runs
 * once the parser reaches it, and a browser paints whatever has arrived before
 * that: on a slow response the first paint showed the default tab (review of
 * #202). So the script runs in the `<head>`, before any group exists, and a
 * `MutationObserver` restores each group as the parser inserts it. Mutation
 * callbacks run at the microtask checkpoint after each parser task, which comes
 * before the browser's next rendering step, so no paint sees a group the
 * observer has not handled.
 *
 * A GROUP IS COMPLETE once the parser has put anything after it — a node can
 * only follow a group whose end tag the parser has passed. Until then its tab
 * or panel for the remembered label may not have arrived, so a group whose key
 * has a remembered label is marked `data-duxt-tab-pending`, which an inline
 * style keeps invisible (still laid out, so nothing shifts). Hidden while
 * incomplete, then right: never the wrong tab.
 *
 * `opacity`, NOT `visibility`: visibility is inherited, so a descendant that
 * sets `visibility: visible` — any styled element in the default panel — showed
 * through a hidden group (review of #202). Opacity hides the group's whole
 * subtree as one layer, and nothing inside can undo it. On `DOMContentLoaded` every
 * group is final, the observer stops and the style goes, so groups rendered
 * later by client-side navigation are untouched by it.
 *
 * Hydration finds the restored markup: the app's module entry runs after the
 * document is parsed, and every mutation was delivered by then.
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
export function duxtTabSyncBoot(
  doc: Document,
  readerOs?: (agent: string) => string | undefined
): void {
  const storageKey = 'duxt-tabs';
  const pending = 'data-duxt-tab-pending';
  let remembered: Record<string, unknown> = {};

  try {
    const storage = doc.defaultView?.localStorage;
    const parsed: unknown = JSON.parse(storage?.getItem(storageKey) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      remembered = parsed as Record<string, unknown>;

    if (storage && typeof remembered.pm !== 'string') {
      const legacy = /(?:^|;\s*)duxt-package-manager=([^;]*)/.exec(doc.cookie);
      if (legacy?.[1]) {
        remembered.pm = decodeURIComponent(legacy[1]);
        storage.setItem(storageKey, JSON.stringify(remembered));
        doc.cookie = 'duxt-package-manager=; Max-Age=0; Path=/; SameSite=Lax';
      }
    }
  } catch {
    // Storage refused (privacy mode, a sandboxed frame): nothing is remembered.
    remembered = {};
  }

  const os = doc.documentElement.hasAttribute('data-duxt-detect-os')
    ? readerOs?.(doc.defaultView?.navigator.userAgent ?? '')
    : undefined;

  // Nothing remembered or detected: every group stays on the first tab the
  // server rendered, so there is nothing to watch and nothing to hide.
  if (
    !os &&
    !Object.values(remembered).some((label) => typeof label === 'string')
  )
    return;

  // Own properties only: a key named `toString` that nobody picked must not
  // read the prototype's function.
  const labelOf = (group: Element) => {
    const key = group.getAttribute('data-duxt-sync') ?? '';
    const label = Object.prototype.hasOwnProperty.call(remembered, key)
      ? remembered[key]
      : undefined;
    return typeof label === 'string' ? label : undefined;
  };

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

  // Idempotent: once the remembered pair is selected there is nothing to swap,
  // so running it again on every parser batch is safe.
  const restore = (group: Element, label: string) => {
    let found = true;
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
      if (!target) found = false;
    }
    return found;
  };

  const complete = (node: Node | null) => {
    for (; node; node = node.parentNode) if (node.nextSibling) return true;
    return false;
  };

  // A pending group is invisible, so it is also INERT: opacity alone leaves
  // its controls in the focus order, and Tab would land on a button nobody
  // can see (review of #202). Only the `inert` this script set is removed.
  const done = new WeakSet<Element>();
  const madeInert = new WeakSet<Element>();
  const pass = (final: boolean) => {
    for (const group of Array.from(doc.querySelectorAll('[data-duxt-sync]'))) {
      if (done.has(group)) continue;
      const label = labelOf(group);
      const detected = os ? group.getAttribute(`data-duxt-os-${os}`) : null;
      const ended =
        final || (label === undefined && detected === null) || complete(group);
      // Only a group that has fully arrived can lack the remembered label.
      const restored = label !== undefined && restore(group, label);
      if (!restored && detected !== null && (ended || label === undefined))
        restore(group, detected);
      if (ended) {
        done.add(group);
        group.removeAttribute(pending);
        if (madeInert.has(group)) group.removeAttribute('inert');
      } else {
        group.setAttribute(pending, '');
        if (!group.hasAttribute('inert')) {
          madeInert.add(group);
          group.setAttribute('inert', '');
        }
      }
    }
  };

  if (doc.readyState !== 'loading') {
    pass(true);
    return;
  }

  const style = doc.createElement('style');
  style.textContent = `[${pending}]{opacity:0!important}`;
  (doc.head ?? doc.documentElement).appendChild(style);

  const observer = new MutationObserver(() => pass(false));
  observer.observe(doc.documentElement, { childList: true, subtree: true });
  pass(false);

  doc.addEventListener(
    'DOMContentLoaded',
    () => {
      observer.disconnect();
      pass(true);
      style.remove();
    },
    { once: true }
  );
}

/** The inline script the layer adds to the head of every page. */
export function duxtTabSyncScript(): string {
  return `(${duxtTabSyncBoot.toString()})(document,${duxtReaderOs.toString()});`;
}

/**
 * A group's slot with every tab it can see wrapped by `wrap`, and those tabs
 * in document order.
 *
 * The walk opens fragments and NATIVE elements only — a `:::div` renders every
 * child it holds, so a tab under it is the group's to see. It never calls a
 * component's slot: the component decides whether, where and how often that
 * slot renders, and the group cannot know before it does. Calling it anyway
 * declared a tab inside a wrapper that never rendered it — a trigger with no
 * panel, which shifted the real panel onto the wrong trigger (review of #202,
 * round 5). So the tabs found here ARE the group's tabs: one inside a
 * component, or drawn by a component's template, is plain content
 * (maintainer verdict on #192, option A — `Tab.vue`).
 *
 * Wrapping is what ties a trigger to its panel: the group renders the
 * returned nodes rather than its raw slot, so each tab found here receives the
 * value its trigger was built with, by construction rather than by counting.
 * A nested group's tabs are its own: the walk stops at it, as at any component.
 * Text and comments are kept — they are content, not tabs.
 */
export function duxtTabTree(
  nodes: readonly unknown[],
  isTab: (type: unknown) => boolean,
  wrap: (node: VNode, index: number) => VNode
): { nodes: unknown[]; tabs: VNode[] } {
  const tabs: VNode[] = [];
  const map = (list: readonly unknown[]): unknown[] =>
    list.flatMap((node): unknown[] => {
      if (Array.isArray(node)) return map(node);
      if (!isVNode(node)) return [node];
      if (node.type === Fragment)
        return Array.isArray(node.children) ? map(node.children) : [node];
      if (isTab(node.type)) {
        tabs.push(node);
        return [wrap(node, tabs.length - 1)];
      }
      if (typeof node.type === 'string' && Array.isArray(node.children)) {
        const clone = cloneVNode(node);
        clone.children = map(node.children) as VNode[];
        // The children changed, so no compiler-made fast path may skip them.
        (clone as { dynamicChildren?: unknown }).dynamicChildren = null;
        return [clone];
      }
      return [node];
    });
  return { nodes: map(nodes), tabs };
}
