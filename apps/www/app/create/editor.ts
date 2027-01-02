import { previewTokens } from './output';
import {
  initialPreview,
  sharedPreset,
  encodePreset,
  type CreatePreset
} from './preset';
import { previewBox, type CreateMode, type CreateView } from './preview';
import {
  acceptDraft,
  createDraft,
  type CreateAxis,
  type CreateProblem,
  type CreateSelection,
  shuffleSelection
} from './selection';

/** Only values accepted by the preview can reach the URL or the export. */
export function useCreateEditor() {
  const router = useRouter();
  const route = router.currentRoute;
  const queryOnEntry = route.value.query;
  const hydrating = import.meta.client && useNuxtApp().isHydrating;
  const start =
    (hydrating ? previewBox()?.initialPreview : undefined) ??
    initialPreview(
      queryOnEntry.preset,
      queryOnEntry.mode,
      queryOnEntry.view,
      useColorMode().value === 'dark'
    );
  // SSR can render a shared theme directly. A static export has the default
  // sidebar in its HTML. Match that markup until the controls are mounted.
  const rendered = useState<CreateSelection>(
    'create:rendered',
    () => start.selection
  );
  const initial = hydrating ? rendered.value : start.selection;
  const draft = ref(createDraft(initial));
  const selection = shallowRef<CreateSelection>(start.selection);
  const tokens = computed(() => previewTokens(selection.value));
  const problems = shallowRef<Partial<Record<CreateAxis, CreateProblem>>>({});
  const mode = ref<CreateMode>(start.mode);
  const view = ref<CreateView>(start.view);
  const preset = computed(() => encodePreset(selection.value));
  const query = computed(() => ({
    preset: preset.value,
    mode: mode.value,
    view: view.value === 'app' ? undefined : view.value
  }));
  const invalid = ref(false);

  watch(
    draft,
    (value) => {
      const next = acceptDraft(selection.value, value);
      selection.value = next.selection;
      problems.value = next.problems;
    },
    { deep: true, flush: 'sync' }
  );

  function apply(value: CreatePreset) {
    draft.value = createDraft(value.selection);
    if (value.mode) mode.value = value.mode;
    if (value.view) view.value = value.view;
  }

  // Docs → Components → Docs can write the same path twice before the first
  // navigation settles. Its cancellation must not clear the newer write.
  const pending = new Map<string, symbol>();
  async function replace(previewChanged = false) {
    invalid.value = false;
    const { query: previous, hash } = route.value;
    const to = { query: { ...previous, ...query.value }, hash };
    const path = router.resolve(to).fullPath;
    if (!pending.size && route.value.fullPath === path) return;
    // The preview changes before asynchronous navigation guards finish.
    // Keep an immediate reload on that same page. Let the router update
    // locale links as usual, and avoid extra writes while dragging a colour.
    if (previewChanged && router.options.history.location !== path)
      router.options.history.replace(path);
    const write = Symbol();
    pending.set(path, write);
    try {
      await router.replace(to);
    } finally {
      if (pending.get(path) === write) pending.delete(path);
    }
  }

  function open(value: CreatePreset) {
    apply(value);
    if (invalid.value) void replace();
  }

  // A bare /create stays bare until edited.
  onMounted(() => {
    const path = route.value.path;
    watch(
      route,
      (next) => {
        if (next.path !== path || pending.has(next.fullPath)) return;
        const { preset: code, mode, view } = next.query;
        const decoded = sharedPreset(code, mode, view);
        invalid.value = code !== undefined && !decoded;
        if (decoded) apply(decoded);
      },
      { immediate: true, flush: 'sync' }
    );
    watch([view, mode, preset], ([page, themeMode], [oldPage, oldMode]) =>
      replace(page !== oldPage || themeMode !== oldMode)
    );
  });

  function reset() {
    draft.value = createDraft();
    if (invalid.value) void replace();
  }
  function shuffle() {
    draft.value = createDraft(shuffleSelection(selection.value));
  }

  function shareUrl() {
    // Drop unrelated query parameters and fragments from the copied link.
    const url = new URL(window.location.pathname, window.location.origin);
    for (const [key, value] of Object.entries(query.value))
      if (value !== undefined) url.searchParams.set(key, value);
    return url.href;
  }

  return {
    draft,
    selection,
    tokens,
    problems,
    mode,
    view,
    preset,
    invalid,
    open,
    reset,
    shuffle,
    shareUrl
  };
}
