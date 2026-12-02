// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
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
    expect(readDuxtTabSync('{"os":"Windows","pm":"bun"}')).toEqual({
      os: 'Windows',
      pm: 'bun'
    });
  });

  it('drops whatever is not a string label', () => {
    expect(readDuxtTabSync('{"os":1,"pm":"bun","x":null}')).toEqual({
      pm: 'bun'
    });
    expect(readDuxtTabSync('["os"]')).toEqual({});
    expect(readDuxtTabSync('not json')).toEqual({});
    expect(readDuxtTabSync(null)).toEqual({});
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
    expect(readDuxtTabSync(localStorage.getItem('duxt-tabs'))).toEqual({
      pm: 'bun'
    });
    expect(document.cookie).not.toContain('duxt-package-manager');
  });

  it('survives storage it cannot parse', () => {
    localStorage.setItem('duxt-tabs', '{broken');
    document.body.innerHTML = group(['macOS', 'Windows'], 'os');

    expect(() => duxtTabSyncBoot(document)).not.toThrow();
    expect(selected(document)).toEqual(['macOS', 'macOS']);
  });

  it('serialises into a script that runs on its own', () => {
    localStorage.setItem('duxt-tabs', '{"os":"Windows"}');
    document.body.innerHTML = group(['macOS', 'Windows'], 'os');

    new Function(duxtTabSyncScript())();

    expect(selected(document)).toEqual(['Windows', 'Windows']);
  });
});
