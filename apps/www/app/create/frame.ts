import code from '#build/create-code';
import type { ThemeCode } from '@duxt/lib/theme-presets';
import { prepareFramedPage } from './renderer';
import type { CreatePreview } from './preview';

export const prepareWebsite = () => prepareFramedPage(code);

/** The home page contains a second live window with the installation guide.
 * Follow the same editor without registering another top-level preview. */
export function followEditor(editor: HTMLElement, preview: CreatePreview) {
  const update = () => {
    const { createMode, createColours, createCode } = editor.dataset;
    preview.setMode(createMode === 'dark' ? 'dark' : 'light');
    preview.apply(JSON.parse(createColours!), createCode as ThemeCode);
  };
  const observer = new MutationObserver(update);
  observer.observe(editor, {
    attributeFilter: [
      'data-create-mode',
      'data-create-colours',
      'data-create-code'
    ]
  });
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) observer.disconnect();
  });
  update();
}
