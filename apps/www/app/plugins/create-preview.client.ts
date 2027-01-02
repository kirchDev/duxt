import {
  CREATE_FAILED,
  CREATE_FRAME,
  CREATE_FRAMED,
  CREATE_MODE,
  CREATE_READY,
  CREATE_REQUEST,
  type CreatePreview,
  isolateStorage
} from '../create/preview';

/** Keeps the documentation page that `/create` frames apart from the site. */
export default defineNuxtPlugin({
  name: 'create-preview',
  // Before anything reads a stored choice.
  order: -17,
  setup(nuxtApp) {
    const frame = window.frameElement;
    if (!frame) return;
    const host =
      frame.closest('[data-duxt-window]')?.ownerDocument.defaultView
        ?.frameElement;
    const editor = host?.closest<HTMLElement>(`[${CREATE_FRAME}]`);
    if (!editor && !frame.closest(`[${CREATE_FRAME}]`)) return;

    document.documentElement.setAttribute(CREATE_FRAMED, '');
    // The frame shares its origin's storage. What a reader tries in here,
    // light or dark above all, must not become a choice for the site.
    isolateStorage();

    const tell = <T>(name: string, detail?: T) =>
      frame.dispatchEvent(new CustomEvent(name, { detail }));

    // The Docs preview follows real articles, search and version changes.
    // Open other destinations separately so /create never nests an editor.
    nuxtApp.hook('app:created', () => {
      const router = useRouter();
      const inDocs =
        !!editor || frame.getAttribute('data-create-view') === 'app';
      const article = (path: string) =>
        inDocs &&
        !/\.[a-z]\w+$/i.test(path) &&
        'slug' in router.resolve(path).params;
      document.addEventListener(
        'click',
        ({ target }) => {
          const link = (target as Element | null)?.closest?.('a[href]');
          if (!(link instanceof HTMLAnchorElement)) return;
          if (
            link.origin === window.location.origin &&
            (link.pathname === window.location.pathname ||
              article(link.pathname))
          )
            return;
          link.target = '_blank';
          link.rel = 'noopener';
        },
        { capture: true }
      );
      router.beforeEach((to, from) => {
        if (to.path === from.path || !from.matched.length || article(to.path))
          return;
        window.open(to.fullPath, '_blank', 'noopener');
        return false;
      });
    });

    nuxtApp.hooks.hookOnce('app:suspense:resolve', async () => {
      try {
        if (nuxtApp.payload.error) throw new Error('The page has an error');
        const { prepareFramedPage, followEditor } =
          await import('../create/framed');
        const { apply } = prepareFramedPage();
        const colorMode = nuxtApp.$colorMode as {
          preference: string;
          value: string;
        };
        const preview: CreatePreview = {
          apply,
          setMode: (mode) => (colorMode.preference = mode)
        };
        if (editor) followEditor(editor, preview);
        else {
          const announce = () => tell(CREATE_READY, preview);
          document.addEventListener(CREATE_REQUEST, announce, { once: true });
          announce();
        }
        watch(
          () => colorMode.value,
          (mode) =>
            (editor ? host! : frame).dispatchEvent(
              new CustomEvent(CREATE_MODE, { detail: mode })
            )
        );
      } catch (error) {
        console.error(error);
        document.addEventListener(CREATE_REQUEST, () => tell(CREATE_FAILED), {
          once: true
        });
        tell(CREATE_FAILED);
      }
    });
  }
});
