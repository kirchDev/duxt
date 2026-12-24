import type {
  ThemeCode,
  ThemeModes,
  ThemeTokens
} from '@duxt/lib/theme-presets';

/**
 * What `/create` and the page in its frame say to each other. Both are this
 * site, so the frame dispatches events on its own `<iframe>` element and hands
 * out functions to call.
 */
export type CreateMode = 'light' | 'dark';

export interface CreatePreview {
  /** Draws a whole selection in place of the one before. */
  apply: (tokens: ThemeModes<ThemeTokens>, code: ThemeCode) => void;
  setMode: (mode: CreateMode) => void;
}

/** On the box around the frame. */
export const CREATE_FRAME = 'data-create-preview';
/** On `<html>` of the framed page, where `brand.css` looks for it. */
export const CREATE_FRAMED = 'data-create-framed';

export const CREATE_READY = 'create-preview-ready';
export const CREATE_FAILED = 'create-preview-failed';
export const CREATE_MODE = 'create-preview-mode';

/** A store for one page load. */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear()
  };
}
