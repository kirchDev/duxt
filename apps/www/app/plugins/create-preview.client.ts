import {
  CREATE_FAILED,
  CREATE_FRAME,
  CREATE_FRAMED,
  CREATE_MODE,
  CREATE_READY,
  type CreatePreview,
  memoryStorage
} from '../create/preview';

/** Keeps the documentation page that `/create` frames apart from the site. */
export default defineNuxtPlugin({
  name: 'create-preview',
  // Before anything reads a stored choice.
  order: -17,
  setup(nuxtApp) {
    const frame = window.frameElement;
    if (!frame?.closest(`[${CREATE_FRAME}]`)) return;

    document.documentElement.setAttribute(CREATE_FRAMED, '');
    // The frame shares its origin's storage. What a reader tries in here,
    // light or dark above all, must not become a choice for the site.
    for (const name of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        configurable: true,
        value: memoryStorage()
      });

    const tell = <T>(name: string, detail?: T) =>
      frame.dispatchEvent(new CustomEvent(name, { detail }));

    // The preview is this one page, so every way out of it opens a tab.
    const { pathname } = window.location;
    document.addEventListener(
      'click',
      ({ target }) => {
        const link = (target as Element | null)?.closest?.('a[href]');
        if (!(link instanceof HTMLAnchorElement)) return;
        if (
          link.origin === window.location.origin &&
          link.pathname === pathname
        )
          return;
        link.target = '_blank';
        link.rel = 'noopener';
      },
      { capture: true }
    );
    nuxtApp.hook('app:created', () => {
      useRouter().beforeEach((to, from) => {
        if (to.path === from.path || !from.matched.length) return;
        window.open(to.fullPath, '_blank', 'noopener');
        return false;
      });
    });

    let prepared = false;
    nuxtApp.hook('app:suspense:resolve', async () => {
      if (prepared) return;
      prepared = true;
      try {
        if (nuxtApp.payload.error) throw new Error('The page has an error');
        const { prepareFramedPage } = await import('../create/framed');
        const { apply } = prepareFramedPage();
        const colorMode = nuxtApp.$colorMode as {
          preference: string;
          value: string;
        };
        tell<CreatePreview>(CREATE_READY, {
          apply,
          setMode: (mode) => (colorMode.preference = mode)
        });
        watch(
          () => colorMode.value,
          (mode) => tell(CREATE_MODE, mode)
        );
      } catch (error) {
        console.error(error);
        tell(CREATE_FAILED);
      }
    });
  }
});
