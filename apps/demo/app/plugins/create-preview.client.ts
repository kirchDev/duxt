import {
  CREATE_APPLY,
  CREATE_FAILED,
  CREATE_FRAMED,
  CREATE_MODE,
  CREATE_READY,
  CREATE_REQUEST,
  isolateStorage
} from '../../../www/app/create/preview';

export default defineNuxtPlugin({
  name: 'create-preview',
  order: -17,
  setup(nuxtApp) {
    if (
      window.parent === window ||
      !document.documentElement.hasAttribute(CREATE_FRAMED)
    )
      return;
    const origin = new URL(useRuntimeConfig().public.createEditorOrigin).origin;
    const duxt = useAppConfig().duxt as DuxtConfig;
    if ('posthog' in duxt) delete duxt.posthog;
    isolateStorage();

    const tell = (type: string, mode?: string) =>
      window.parent.postMessage({ type, mode }, origin);

    nuxtApp.hooks.hookOnce('app:suspense:resolve', async () => {
      try {
        if (nuxtApp.payload.error)
          throw new Error('The demo page has an error');
        const { prepareDemo } = await import('../create/frame');
        const apply = prepareDemo(
          nuxtApp.$colorMode as { preference: string; value: string },
          (mode) => tell(CREATE_MODE, mode)
        );
        window.addEventListener('message', (event) => {
          if (event.source !== window.parent || event.origin !== origin) return;
          const data = event.data;
          if (data?.type === CREATE_REQUEST) tell(CREATE_READY);
          else if (data?.type === CREATE_APPLY) apply(data.preset, data.mode);
        });
        tell(CREATE_READY);
      } catch (error) {
        console.error(error);
        tell(CREATE_FAILED);
      }
    });
  }
});
