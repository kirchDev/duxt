import { h, render } from 'vue';
import { readStoredJson, writeStoredJson } from '@duxt/utils/stored-json';
import {
  duxtConsentAsked,
  duxtConsentChoices,
  duxtConsentRecords,
  type DuxtConsentRecords
} from '../utils/consent';
import { duxtConsentVideos } from '../utils/consent-videos';

const STORAGE_KEY = 'duxt:consent';

function inLivePreview(): boolean {
  try {
    const frame = window.frameElement;
    return (
      frame?.localName === 'iframe' &&
      frame.ownerDocument.location?.origin === window.location.origin &&
      frame.closest('[data-duxt-window]') !== null
    );
  } catch {
    return false;
  }
}

/**
 * Keeps the reader's choice and hands it to `useDuxtConsent`.
 *
 * The server only connects, so the footer link and the video placeholders are
 * in the page. Whether to ask is decided in the browser.
 */
export default defineNuxtPlugin({
  name: 'duxt-consent',
  setup(nuxtApp) {
    const consent = useDuxtConsent();
    const open = ref(false);
    consent.connect({
      open: () => (open.value = true),
      allow: (id) => save({ [id]: true })
    });
    if (import.meta.server) return;

    for (const service of duxtConsentVideos) consent.register(service);

    const duxt = useAppConfig().duxt as unknown as DuxtConfig | undefined;
    const gpc =
      (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl ===
      true;
    const read = () =>
      duxtConsentRecords(readStoredJson(STORAGE_KEY), {
        now: Date.now(),
        gpc,
        renewAfterDays: duxt?.consent?.renewAfterDays
      });

    const records = shallowRef<DuxtConsentRecords>(read());
    /** The browser keeps nothing: do not ask again before the next page load. */
    const unstored = ref(false);

    function save(choices: Record<string, boolean>) {
      const at = Date.now();
      const next = { ...read() };
      for (const [id, allowed] of Object.entries(choices))
        next[id] = { allowed, at, ...(gpc ? { gpc } : {}) };

      if (writeStoredJson(STORAGE_KEY, next)) {
        records.value = next;
        return;
      }
      // An older yes must not outlive a no that could not be written.
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Nothing is readable either, so nothing was allowed.
      }
      records.value = {};
      unstored.value = true;
    }

    // Another tab changed the choice, or the browser brought this page back.
    for (const event of ['storage', 'pageshow'])
      window.addEventListener(event, () => (records.value = read()));

    const preview = inLivePreview();
    const asked = computed(() =>
      preview || gpc || unstored.value
        ? []
        : duxtConsentAsked(consent.services.value, records.value)
    );
    watchEffect(() =>
      consent.set(
        duxtConsentChoices(consent.services.value, records.value, gpc)
      )
    );

    // Outside the app's own tree: no server render to match, and the banner
    // stays on the error page, which replaces `app.vue`. First in the document,
    // so it is the first thing a keyboard or a screen reader meets.
    let mounted = false;
    nuxtApp.hook('app:mounted', () => {
      watchEffect(async () => {
        if (mounted || (!open.value && !asked.value.length)) return;
        mounted = true;
        const { default: DuxtConsent } =
          await import('../components/DuxtConsent.vue');
        const node = h(DuxtConsent, { choice: { open, asked, save } });
        node.appContext = nuxtApp.vueApp._context;
        const host = document.createElement('div');
        document.body.prepend(host);
        render(node, host);
      });
    });
  }
});
