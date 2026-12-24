import { CREATE_FRAME } from '../create/preview';

/** The outer page owns analytics and consent for a page it frames. */
export default defineNuxtPlugin({
  name: 'landing-preview',
  // Before duxt-posthog registers the service or reads an existing choice.
  order: -16,
  setup() {
    if (
      !window.frameElement?.closest(
        `[aria-labelledby="duxt-demo"] [data-duxt-window], [${CREATE_FRAME}]`
      )
    )
      return;
    const duxt = useAppConfig().duxt as DuxtConfig;
    delete duxt.posthog;
  }
});
