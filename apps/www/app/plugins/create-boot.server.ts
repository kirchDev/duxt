import editorBoot from '#build/create-boot';
import { applyInitialTheme } from '../create/initial-theme';
import { siteViews, viewPaths } from '../create/views';

/** Paint the real document in the parent's chosen mode from its first frame.
 * Normal visits to the same routes retain the reader's site colours. */
function frameBoot(doc: Document, apply: typeof applyInitialTheme) {
  const frame = doc.defaultView?.frameElement;
  const host =
    frame?.closest('[data-duxt-window]')?.ownerDocument.defaultView
      ?.frameElement;
  const editor =
    frame?.closest<HTMLElement>('[data-create-preview]') ??
    host?.closest<HTMLElement>('[data-create-preview]');
  if (!editor) return;
  const mode = editor.dataset.createMode === 'dark' ? 'dark' : 'light';
  apply(doc, mode, JSON.parse(editor.dataset.createColours ?? '{}')[mode]);
}

export default defineNuxtPlugin(() => {
  const { locales } = useRuntimeConfig().public.i18n as {
    locales?: Parameters<typeof localeCodesOf>[0];
  };
  const path = stripLocalePrefix(useRoute().path, localeCodesOf(locales));
  const boot =
    path === '/create'
      ? editorBoot
      : path === '/getting-started/installation' ||
          siteViews.some((name) => viewPaths[name] === path)
        ? `(${frameBoot.toString()})(document, ${applyInitialTheme.toString()});`
        : undefined;
  if (boot)
    useHead({
      script: [
        {
          key: 'create-boot',
          tagPosition: 'bodyOpen',
          innerHTML: boot
        }
      ]
    });
});
