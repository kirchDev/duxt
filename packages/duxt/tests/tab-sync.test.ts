// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Fragment, createCommentVNode, createTextVNode, h } from 'vue';
import type { VNode } from 'vue';
import {
  createDuxtTabStore,
  duxtTabTree,
  duxtTabActive,
  duxtTabIndex,
  duxtTabSyncBoot,
  duxtTabSyncScript,
  readDuxtTabSync
} from '../app/utils/tab-sync';

/**
 * A group as the components render it: the first tab selected, each choice
 * and panel carrying its label, the selected pair marked.
 */
function group(labels: string[], sync?: string, inner = '') {
  const attributes = sync ? ` data-duxt-sync="${sync}"` : '';
  const choices = labels
    .map((label, index) =>
      index === 0
        ? `<button role="tab" data-duxt-tab-choice="${label}" data-duxt-selected="" data-state="active" aria-selected="true" tabindex="0" class="on">${label}</button>`
        : `<button role="tab" data-duxt-tab-choice="${label}" data-state="inactive" aria-selected="false" tabindex="-1" class="off">${label}</button>`
    )
    .join('');
  const panels = labels
    .map((label, index) =>
      index === 0
        ? `<div role="tabpanel" data-duxt-tab-panel="${label}" data-duxt-selected="" data-state="active" style="animation-duration: 0s;">${label} body${inner}</div>`
        : `<div role="tabpanel" data-duxt-tab-panel="${label}" data-state="inactive" hidden="">${label} body</div>`
    )
    .join('');
  return `<section data-duxt-tabs=""${attributes}>${choices}${panels}</section>`;
}

const selected = (root: ParentNode) =>
  Array.from(root.querySelectorAll('[data-duxt-selected]')).map(
    (element) =>
      element.getAttribute('data-duxt-tab-choice') ??
      element.getAttribute('data-duxt-tab-panel')
  );

describe('readDuxtTabSync', () => {
  it('keeps string labels under their keys', () => {
    expect(readDuxtTabSync('{"os":"Windows","pm":"bun"}')).toEqual(
      new Map([
        ['os', 'Windows'],
        ['pm', 'bun']
      ])
    );
  });

  it('drops whatever is not a string label', () => {
    expect(readDuxtTabSync('{"os":1,"pm":"bun","x":null}')).toEqual(
      new Map([['pm', 'bun']])
    );
    expect(readDuxtTabSync('["os"]')).toEqual(new Map());
    expect(readDuxtTabSync('not json')).toEqual(new Map());
    expect(readDuxtTabSync(null)).toEqual(new Map());
  });

  it('keeps a key named like an Object.prototype member', () => {
    expect(readDuxtTabSync('{"__proto__":"Windows","toString":"bun"}')).toEqual(
      new Map([
        ['__proto__', 'Windows'],
        ['toString', 'bun']
      ])
    );
  });
});

describe('duxtTabIndex', () => {
  it('picks the remembered label', () => {
    expect(duxtTabIndex(['macOS', 'Windows', 'Linux'], 'Windows')).toBe(1);
  });

  it('keeps the first tab where the group lacks the remembered label', () => {
    expect(duxtTabIndex(['macOS', 'Linux'], 'Windows')).toBe(0);
    expect(duxtTabIndex(['macOS', 'Linux'], undefined)).toBe(0);
  });
});

describe('duxtTabActive', () => {
  const tabs = ['macOS', 'Windows', 'Linux'].map((label, index) => ({
    value: `tab-${index}`,
    label
  }));
  const withoutWindows = [tabs[0]!, tabs[2]!];

  it("follows the group's own pick while nothing is remembered", () => {
    expect(duxtTabActive(tabs, undefined, 'tab-2')).toBe('tab-2');
    expect(duxtTabActive(tabs, undefined, undefined)).toBe('tab-0');
  });

  it('shows the remembered label where the group has it', () => {
    expect(duxtTabActive(tabs, 'Windows', 'tab-2')).toBe('tab-1');
  });

  // The sequence from the review of #202: Linux picked in a group without
  // Windows, then Windows picked in another group on the same key. The
  // group's own earlier pick must not outlive the shared choice — the boot
  // script would show macOS on the next load, so the live page must too.
  it('falls back to the first tab, not its own earlier pick, when it lacks the label', () => {
    expect(duxtTabActive(withoutWindows, 'Windows', 'tab-2')).toBe('tab-0');
  });

  it('agrees with the boot rule for every remembered label', () => {
    for (const remembered of ['macOS', 'Windows', 'Linux', 'BeOS'])
      for (const local of [undefined, 'tab-0', 'tab-2']) {
        const labels = withoutWindows.map((tab) => tab.label);
        expect(duxtTabActive(withoutWindows, remembered, local)).toBe(
          withoutWindows[duxtTabIndex(labels, remembered)]!.value
        );
      }
  });

  // Review of #202, round 2: two unnamed fences in one language share a
  // label. Clicking the second stores that label; the first match must not
  // take the selection back from it.
  it('keeps its own pick among several tabs with the remembered label', () => {
    const twins = [
      { value: 'code-0', label: 'bash' },
      { value: 'code-1', label: 'bash' },
      { value: 'code-2', label: 'powershell' }
    ];
    expect(duxtTabActive(twins, 'bash', 'code-1')).toBe('code-1');
    expect(duxtTabActive(twins, 'bash', undefined)).toBe('code-0');
    expect(duxtTabActive(twins, 'bash', 'code-2')).toBe('code-0');
  });

  it('has nothing to show without tabs', () => {
    expect(duxtTabActive([], 'Windows', undefined)).toBeUndefined();
  });
});

describe('createDuxtTabStore', () => {
  function memory() {
    const items = new Map<string, string>();
    return {
      items,
      storage: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value)
      } as unknown as Storage
    };
  }

  it('remembers and persists a pick under its key', () => {
    const { items, storage } = memory();
    const store = createDuxtTabStore(() => storage);
    store.set('os', 'Windows');
    expect(store.get('os')).toBe('Windows');
    expect(JSON.parse(items.get('duxt-tabs')!)).toEqual({ os: 'Windows' });
  });

  it('holds any author-chosen key, prototype names included', () => {
    const { items, storage } = memory();
    const store = createDuxtTabStore(() => storage);
    for (const key of [
      '__proto__',
      'constructor',
      'toString',
      'hasOwnProperty'
    ])
      store.set(key, `${key}-label`);
    for (const key of [
      '__proto__',
      'constructor',
      'toString',
      'hasOwnProperty'
    ])
      expect(store.get(key)).toBe(`${key}-label`);

    const persisted = readDuxtTabSync(items.get('duxt-tabs'));
    expect(persisted.get('__proto__')).toBe('__proto__-label');
    expect(persisted.size).toBe(4);
  });

  it('reads nothing for a key nobody picked, prototype names included', () => {
    const store = createDuxtTabStore(() => undefined);
    for (const key of ['__proto__', 'constructor', 'toString'])
      expect(store.get(key)).toBeUndefined();
  });

  it('loads and replaces its picks from a stored value', () => {
    const store = createDuxtTabStore(() => undefined);
    store.replace('{"os":"Windows","__proto__":"bun"}');
    expect(store.get('__proto__')).toBe('bun');
    store.replace('{"pm":"pnpm"}');
    expect(store.get('os')).toBeUndefined();
    expect(store.get('__proto__')).toBeUndefined();
    expect(store.get('pm')).toBe('pnpm');
  });
});

describe('duxtTabSyncBoot', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'duxt-package-manager=; Max-Age=0; Path=/';
    document.body.innerHTML = '';
  });

  it('moves every group with the remembered key to the remembered tab', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML =
      group(['macOS', 'Windows'], 'os') + group(['Linux', 'Windows'], 'os');

    duxtTabSyncBoot(document);

    const [first, second] = document.querySelectorAll('section');
    expect(selected(first!)).toEqual(['Windows', 'Windows']);
    expect(selected(second!)).toEqual(['Windows', 'Windows']);

    // Exactly the attributes a selected control carries — the markup Vue
    // would render with that tab selected.
    const windows = first!.querySelector('[data-duxt-tab-choice="Windows"]')!;
    expect(windows.getAttribute('data-state')).toBe('active');
    expect(windows.getAttribute('aria-selected')).toBe('true');
    expect(windows.getAttribute('tabindex')).toBe('0');
    expect(windows.getAttribute('class')).toBe('on');
    const panel = first!.querySelector('[data-duxt-tab-panel="Windows"]')!;
    expect(panel.hasAttribute('hidden')).toBe(false);
    expect(panel.getAttribute('style')).toBe('animation-duration: 0s;');
    const mac = first!.querySelector('[data-duxt-tab-panel="macOS"]')!;
    expect(mac.hasAttribute('hidden')).toBe(true);
    expect(mac.hasAttribute('style')).toBe(false);
  });

  it('leaves a group without the remembered label on its first tab', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML = group(['macOS', 'Linux'], 'os');

    duxtTabSyncBoot(document);

    expect(selected(document)).toEqual(['macOS', 'macOS']);
  });

  it('leaves groups without a sync key alone', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML = group(['macOS', 'Windows']);

    duxtTabSyncBoot(document);

    expect(selected(document)).toEqual(['macOS', 'macOS']);
  });

  it('keeps a nested group out of its parent', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML = group(
      ['macOS', 'Windows'],
      'os',
      group(['Windows', 'macOS'])
    );

    duxtTabSyncBoot(document);

    const [outer, inner] = document.querySelectorAll('section');
    expect(
      outer!
        .querySelector('[data-duxt-tab-choice="Windows"]')!
        .hasAttribute('data-duxt-selected')
    ).toBe(true);
    expect(
      inner!
        .querySelector('[data-duxt-tab-choice="Windows"]')!
        .hasAttribute('data-duxt-selected')
    ).toBe(true);
    expect(
      inner!
        .querySelector('[data-duxt-tab-choice="macOS"]')!
        .hasAttribute('data-duxt-selected')
    ).toBe(false);
  });

  it('adopts the old package-manager cookie once', () => {
    document.cookie = 'duxt-package-manager=bun; Path=/';
    document.body.innerHTML = group(['pnpm', 'bun'], 'pm');

    duxtTabSyncBoot(document);

    expect(selected(document)).toEqual(['bun', 'bun']);
    expect(readDuxtTabSync(localStorage.getItem('duxt-tabs'))).toEqual(
      new Map([['pm', 'bun']])
    );
    expect(document.cookie).not.toContain('duxt-package-manager');
  });

  it('survives storage it cannot parse', () => {
    localStorage.setItem('duxt-tabs', '{broken');
    document.body.innerHTML = group(['macOS', 'Windows'], 'os');

    expect(() => duxtTabSyncBoot(document)).not.toThrow();
    expect(selected(document)).toEqual(['macOS', 'macOS']);
  });

  describe('while the document is still being parsed', () => {
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    const append = (html: string) =>
      document.body.insertAdjacentHTML('beforeend', html);
    const pendingStyle = () =>
      Array.from(document.head.querySelectorAll('style')).find((style) =>
        style.textContent?.includes('data-duxt-tab-pending')
      );

    beforeEach(() => {
      Object.defineProperty(document, 'readyState', {
        configurable: true,
        get: () => 'loading'
      });
      return () => {
        delete (document as { readyState?: unknown }).readyState;
        pendingStyle()?.remove();
      };
    });

    it('restores a group as it arrives, and keeps it hidden until it is complete', async () => {
      localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
      duxtTabSyncBoot(document);
      expect(pendingStyle()?.textContent).toBe(
        '[data-duxt-tab-pending]{opacity:0!important}'
      );

      // The parser has reached the group but nothing after it: it may still
      // be missing the remembered tab, so it is not shown yet.
      append(group(['macOS', 'Windows'], 'os'));
      await settle();
      const section = document.querySelector('section')!;
      expect(selected(document)).toEqual(['Windows', 'Windows']);
      expect(section.hasAttribute('data-duxt-tab-pending')).toBe(true);
      // Invisible and out of the focus order alike.
      expect(section.hasAttribute('inert')).toBe(true);

      // Anything after the group means its end tag was parsed.
      append('<p>next</p>');
      await settle();
      expect(section.hasAttribute('data-duxt-tab-pending')).toBe(false);
      expect(section.hasAttribute('inert')).toBe(false);
      expect(selected(section)).toEqual(['Windows', 'Windows']);
    });

    it('finishes the panel once it arrives after its control', async () => {
      localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
      duxtTabSyncBoot(document);

      // Controls and the first panel have arrived, the Windows panel not yet.
      const [head, tail] = group(['macOS', 'Windows'], 'os').split(
        '<div role="tabpanel" data-duxt-tab-panel="Windows"'
      );
      append(`${head}</section>`);
      await settle();
      const section = document.querySelector('section')!;
      expect(section.hasAttribute('data-duxt-tab-pending')).toBe(true);

      section.insertAdjacentHTML(
        'beforeend',
        `<div role="tabpanel" data-duxt-tab-panel="Windows"${tail!.replace('</section>', '')}`
      );
      append('<p>next</p>');
      await settle();
      expect(selected(section)).toEqual(['Windows', 'Windows']);
      expect(section.hasAttribute('data-duxt-tab-pending')).toBe(false);
    });

    it('never hides a group whose key has nothing remembered', async () => {
      localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
      duxtTabSyncBoot(document);
      append(group(['pnpm', 'bun'], 'pm'));
      await settle();
      expect(
        document.querySelector('section')!.hasAttribute('data-duxt-tab-pending')
      ).toBe(false);
    });

    it('settles every group and steps aside on DOMContentLoaded', async () => {
      localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
      duxtTabSyncBoot(document);
      append(group(['macOS', 'Windows'], 'os'));
      await settle();

      document.dispatchEvent(new Event('DOMContentLoaded'));
      const first = document.querySelector('section')!;
      expect(first.hasAttribute('data-duxt-tab-pending')).toBe(false);
      expect(first.hasAttribute('inert')).toBe(false);
      expect(pendingStyle()).toBeUndefined();

      // A group the app renders later is the app's own business.
      append(group(['macOS', 'Windows'], 'os'));
      await settle();
      expect(selected(document.querySelectorAll('section')[1]!)).toEqual([
        'macOS',
        'macOS'
      ]);
    });

    it('does nothing at all where nothing is remembered', async () => {
      duxtTabSyncBoot(document);
      expect(pendingStyle()).toBeUndefined();
      append(group(['macOS', 'Windows'], 'os'));
      await settle();
      expect(
        document.querySelector('section')!.hasAttribute('data-duxt-tab-pending')
      ).toBe(false);
    });
  });

  describe("with a choice for the reader's system", () => {
    const html = document.documentElement;
    const onMac = () => 'macos';
    const detecting = (labels: string[]) =>
      group(labels, 'install').replace(
        '<section',
        '<section data-duxt-os-macos="Homebrew"'
      );

    beforeEach(() => html.setAttribute('data-duxt-detect-os', ''));
    afterEach(() => html.removeAttribute('data-duxt-detect-os'));

    it('selects it while nothing is remembered', () => {
      document.body.innerHTML = detecting(['npm', 'Homebrew']);
      duxtTabSyncBoot(document, onMac);
      expect(selected(document)).toEqual(['Homebrew', 'Homebrew']);
    });

    it('lets the remembered pick win', () => {
      localStorage.setItem('duxt-tabs', '{"install":"npm"}');
      document.body.innerHTML = detecting(['curl', 'npm', 'Homebrew']);
      duxtTabSyncBoot(document, onMac);
      expect(selected(document)).toEqual(['npm', 'npm']);
    });

    it('detects where the group lacks the remembered pick', () => {
      localStorage.setItem('duxt-tabs', '{"install":"Cargo"}');
      document.body.innerHTML = detecting(['npm', 'Homebrew']);
      duxtTabSyncBoot(document, onMac);
      expect(selected(document)).toEqual(['Homebrew', 'Homebrew']);
    });

    it('detects where storage is refused', () => {
      const storage = vi
        .spyOn(Storage.prototype, 'getItem')
        .mockImplementation(() => {
          throw new Error('refused');
        });
      document.body.innerHTML = detecting(['npm', 'Homebrew']);
      duxtTabSyncBoot(document, onMac);
      storage.mockRestore();
      expect(selected(document)).toEqual(['Homebrew', 'Homebrew']);
    });

    it('keeps the first choice on another system or an unasked page', () => {
      document.body.innerHTML = detecting(['npm', 'Homebrew']);
      duxtTabSyncBoot(document, () => 'linux');
      expect(selected(document)).toEqual(['npm', 'npm']);
      html.removeAttribute('data-duxt-detect-os');
      duxtTabSyncBoot(document, onMac);
      expect(selected(document)).toEqual(['npm', 'npm']);
    });
  });

  it('serialises into a script that runs on its own', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML = group(['macOS', 'Windows'], 'os');

    new Function(duxtTabSyncScript())();

    expect(selected(document)).toEqual(['Windows', 'Windows']);
  });
});

describe('duxtTabTree', () => {
  const Tab = { name: 'Tab', render: () => null };
  const Group = { name: 'TabGroup', render: () => null };
  const Callout = { name: 'Callout', render: () => null };
  const Wrapped = { name: 'Wrapped', render: () => null };
  const tab = (label: string) => h(Tab, { label });
  const labels = (nodes: VNode[]) =>
    nodes.map((node) => (node.props as { label: string }).label);
  const tree = (nodes: unknown[]) =>
    duxtTabTree(
      nodes,
      (type) => type === Tab,
      (node, index) => h(Wrapped, { index, node })
    );
  const scan = (nodes: unknown[]) => labels(tree(nodes).tabs);

  it('opens fragments however deep (review of #202, round 4)', () => {
    expect(
      scan([
        tab('direct'),
        h(Fragment, [h(Fragment, [createTextVNode(' '), tab('deep')])])
      ])
    ).toEqual(['direct', 'deep']);
  });

  it('reads tabs under native elements in document order', () => {
    expect(
      scan([
        tab('one'),
        h('div', [h('section', [tab('under a section')])]),
        createCommentVNode('v-if'),
        tab('last')
      ])
    ).toEqual(['one', 'under a section', 'last']);
  });

  it("never calls a component's slot (review of #202, round 5)", () => {
    let called = 0;
    const slot = () => {
      called++;
      return [tab('maybe never rendered')];
    };
    expect(
      scan([
        h(Callout, null, { default: slot }),
        tab('windows'),
        h(Group, null, { default: slot })
      ])
    ).toEqual(['windows']);
    expect(called).toBe(0);
  });

  it('wraps each tab it found with its index, in place', () => {
    const { nodes } = tree([
      tab('one'),
      h('div', { class: 'note' }, [createTextVNode('text'), tab('two')]),
      h(Callout, null, { default: () => [tab('three')] })
    ]);
    const [first, div, callout] = nodes as VNode[];
    expect(first?.type).toBe(Wrapped);
    expect(first?.props).toMatchObject({ index: 0 });
    expect(div?.type).toBe('div');
    expect(div?.props).toEqual({ class: 'note' });
    const [text, second] = (div?.children ?? []) as VNode[];
    expect(text?.children).toBe('text');
    expect(second?.type).toBe(Wrapped);
    expect(second?.props).toMatchObject({ index: 1 });
    expect(callout?.type).toBe(Callout);
  });
});
