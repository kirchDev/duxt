import type {
  ThemeCode,
  ThemeModes,
  ThemeTokens
} from '@duxt/lib/theme-presets';
import type { CreatePreset } from './preset';

/**
 * Local frames hand the editor functions via DOM events. The demo lives on
 * a different origin, so it exchanges preset codes and modes by message.
 */
export type CreateMode = 'light' | 'dark';
export type { CreateView } from './views';
export type CreateStatus = 'loading' | 'ready' | 'failed';

export interface CreatePreview {
  /** Draws a whole selection in place of the one before. */
  apply: (tokens: ThemeModes<ThemeTokens>, code: ThemeCode) => void;
  setMode: (mode: CreateMode) => void;
}

/** On the box around the frame. */
export const CREATE_FRAME = 'data-create-preview';

/** Nuxt temporarily drops the query while hydrating a prerendered route.
 * Pass the parsed link from the inline script to the editor on its own box. */
export function previewBox() {
  return document.querySelector<
    HTMLElement & {
      initialPreview?: Required<CreatePreset>;
    }
  >(`[${CREATE_FRAME}]`);
}

/** On `<html>` of the framed page, where `brand.css` looks for it. */
export const CREATE_FRAMED = 'data-create-framed';

export const CREATE_APPLY = 'create-preview-apply';
export const CREATE_REQUEST = 'create-preview-request';
export const CREATE_READY = 'create-preview-ready';
export const CREATE_FAILED = 'create-preview-failed';
export const CREATE_MODE = 'create-preview-mode';

/** A store for one page load. */
function memoryStorage(): Storage {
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

/** Preview choices belong to the framed document alone. */
export function isolateStorage() {
  for (const name of ['localStorage', 'sessionStorage'])
    Object.defineProperty(window, name, {
      configurable: true,
      value: memoryStorage()
    });
}
