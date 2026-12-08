import type { ComputedRef, ShallowRef } from 'vue';

interface DuxtConsentState {
  services: ShallowRef<readonly DuxtConsentService[]>;
  choices: ShallowRef<Readonly<Record<string, boolean | undefined>>>;
  tool: ShallowRef<DuxtConsentTool | undefined>;
}

/**
 * Where a service that needs the reader's consent meets whatever asks for it.
 *
 * A service calls `register` and loads only while `allowed` is true. A consent
 * tool calls `connect`, shows `services` and reports the choice with `set`.
 * Neither knows the other, and duxt itself asks nothing and stores nothing.
 *
 * Kept on the Nuxt app and out of the payload: the choice belongs to a browser,
 * and a prerendered page is the same for every reader.
 */
export function useDuxtConsent() {
  const nuxtApp = useNuxtApp() as ReturnType<typeof useNuxtApp> & {
    _duxtConsent?: DuxtConsentState;
  };
  const state: DuxtConsentState = (nuxtApp._duxtConsent ??= {
    services: shallowRef([]),
    choices: shallowRef({}),
    tool: shallowRef()
  });

  const services: ComputedRef<readonly DuxtConsentService[]> = computed(
    () => state.services.value
  );

  return {
    /** Every registered service. */
    services,
    /** Whether a consent tool is there to ask. */
    connected: computed(() => Boolean(state.tool.value)),

    /** Describe a service. The same `id` again replaces it. */
    register(service: DuxtConsentService): void {
      state.services.value = [
        ...state.services.value.filter(({ id }) => id !== service.id),
        service
      ];
    },
    /** The reader's answer, reactive: undefined until there is one. */
    allowed: (id: string): boolean | undefined => state.choices.value[id],

    /** For the consent tool: take the place of whatever asked before. */
    connect(tool: DuxtConsentTool): void {
      state.tool.value = tool;
    },
    /** For the consent tool: the whole choice. What it leaves out is unanswered. */
    set(choices: Record<string, boolean | undefined>): void {
      state.choices.value = { ...choices };
    },

    /** Show the reader their choice. Nothing happens without a tool. */
    open: (): void => state.tool.value?.open(),
    /** The reader allowed this service for good, in its own place. */
    allow: (id: string): void => state.tool.value?.allow(id)
  };
}
