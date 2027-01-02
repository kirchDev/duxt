import { previewTokens } from './output';
import { displayPreset, encodePreset, initialPreview } from './preset';
import { previewBox } from './preview';
import { frameSource, views } from './views';

/**
 * Prerendered pages serve the same HTML for every query. Restore the selected
 * view and its colours as the parser reaches the controls, before the first
 * paint. As with the layer's synced tabs, stop observing once all panes exist.
 */
const params = new URLSearchParams(document.location.search);
function single(key: string) {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] : undefined;
}
const start = initialPreview(
  single('preset'),
  single('mode'),
  single('view'),
  document.documentElement.classList.contains('dark')
);
const { mode, view, selection } = start;
const colours = JSON.stringify(previewTokens(selection));
const preset = encodePreset(selection);
const shown = displayPreset(preset);
const restore = () => {
  const code = document.querySelector('[data-create-preset]');
  if (code && code.textContent !== shown) code.textContent = shown;
  const box = previewBox();
  if (!box) return;
  box.initialPreview = start;
  box.dataset.createMode = mode;
  box.dataset.createCode = selection.code;
  box.dataset.createColours = colours;
  for (const button of box.querySelectorAll<HTMLButtonElement>(
    '[data-create-choice]'
  ))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.createChoice === view)
    );
  const buttons = box.querySelectorAll<HTMLButtonElement>(
    '[data-create-toggle="mode"] button'
  );
  const off = buttons[mode === 'dark' ? 0 : 1];
  const on = buttons[mode === 'dark' ? 1 : 0];
  if (off && on && on.getAttribute('aria-pressed') !== 'true') {
    [on.className, off.className] = [off.className, on.className];
    on.setAttribute('aria-pressed', 'true');
    off.setAttribute('aria-pressed', 'false');
  }
  const panes = box.querySelectorAll<HTMLElement>('[data-create-pane]');
  for (const pane of panes) {
    pane.inert = pane.dataset.createPane !== view;
    if (!pane.inert && pane.dataset.createStatus === 'idle')
      pane.dataset.createStatus = 'loading';
    pane.classList.toggle('invisible', pane.inert);
  }
  if (panes.length === views.length) observer.disconnect();
};
const observer = new MutationObserver(restore);
observer.observe(document.body, { childList: true, subtree: true });
// The parser may still be creating the frame's about:blank document when
// the observer runs. Assigning src then can be lost. At the interactive
// transition the frame is complete and deferred scripts have not yet run.
document.addEventListener(
  'readystatechange',
  () => {
    observer.disconnect();
    const frame = previewBox()?.querySelector<HTMLIFrameElement>(
      `[data-create-view="${view}"]`
    );
    if (frame?.dataset.createSrc && !frame.hasAttribute('src'))
      frame.src = frameSource(view, frame.dataset.createSrc, preset, mode);
  },
  { once: true }
);
