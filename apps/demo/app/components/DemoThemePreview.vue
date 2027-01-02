<script setup lang="ts">
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import type { ThemeCode, ThemeFont } from '@duxt/lib/theme-presets';
import {
  themeAccents,
  themeActiveItems,
  themeBases,
  themeCodeFonts,
  themeCodes,
  themeDefaults,
  themeDensities,
  themeFonts,
  themeRadii,
  themeReadingWidths,
  themeTokens
} from '@duxt/lib/theme-presets';

/**
 * Every axis of `duxt.theme`, applied to one box instead of the whole site.
 *
 * A site picks its presets when it is built. This draws the same data in the
 * browser: the tokens as custom properties on the box, in the mode the reader
 * is in. The choice is this component's own and is gone with the page.
 */
const NO_ACCENT = 'none';
const defaults = {
  base: 'neutral' as keyof typeof themeBases,
  accent: NO_ACCENT as keyof typeof themeAccents | typeof NO_ACCENT,
  radius: 'md' as keyof typeof themeRadii,
  body: 'system' as ThemeFont,
  heading: 'system' as ThemeFont,
  code: themeDefaults.code as ThemeCode,
  codeFont: themeDefaults.codeFont as keyof typeof themeCodeFonts,
  readingWidth: themeDefaults.readingWidth as keyof typeof themeReadingWidths,
  density: themeDefaults.density as keyof typeof themeDensities,
  activeItem: themeDefaults.activeItem as keyof typeof themeActiveItems
};
const selection = reactive({ ...defaults });
const changed = computed(() =>
  Object.entries(defaults).some(
    ([axis, value]) => selection[axis as keyof typeof defaults] !== value
  )
);
const reset = () => Object.assign(selection, defaults);

const axes = [
  { axis: 'base', label: 'Base colour', names: Object.keys(themeBases) },
  {
    axis: 'accent',
    label: 'Accent',
    names: [NO_ACCENT, ...Object.keys(themeAccents)]
  },
  { axis: 'radius', label: 'Radius', names: Object.keys(themeRadii) },
  { axis: 'body', label: 'Text font', names: Object.keys(themeFonts) },
  { axis: 'heading', label: 'Heading font', names: Object.keys(themeFonts) },
  { axis: 'codeFont', label: 'Code font', names: Object.keys(themeCodeFonts) },
  { axis: 'code', label: 'Code theme', names: Object.keys(themeCodes) },
  {
    axis: 'readingWidth',
    label: 'Reading width',
    names: Object.keys(themeReadingWidths)
  },
  { axis: 'density', label: 'Spacing', names: Object.keys(themeDensities) },
  {
    axis: 'activeItem',
    label: 'Active menu item',
    names: Object.keys(themeActiveItems)
  }
] as const;

const mode = useColorMode();
const style = computed(() => {
  const { accent, body, heading, ...rest } = selection;
  const tokens = themeTokens({
    ...rest,
    accent: accent === NO_ACCENT ? undefined : accent,
    font: { body, heading }
  })[mode.value === 'dark' ? 'dark' : 'light'];
  return Object.fromEntries(
    Object.entries(tokens).map(([name, value]) => [`--${name}`, value])
  );
});

const sample = `// Books a berth and returns the consignment.
export async function book(berth: string, crates = 12) {
  const response = await fetch(\`/consignments/\${berth}\`, {
    method: 'POST',
    body: JSON.stringify({ crates, fragile: true })
  });
  return response.ok ? response.json() : null;
}`;
const body = ref(
  JSON.stringify({ berth: 'north-3', crates: 12, fragile: true }, null, 2)
);

// The site's own pair is `github`. The others load when somebody picks one.
const pairs = {
  github: undefined,
  'github-default': () => [
    import('shiki/themes/github-light-default.mjs'),
    import('shiki/themes/github-dark-default.mjs')
  ],
  'github-high-contrast': () => [
    import('shiki/themes/github-light-high-contrast.mjs'),
    import('shiki/themes/github-dark-high-contrast.mjs')
  ]
} satisfies Record<ThemeCode, (() => Promise<unknown>[]) | undefined>;

async function highlight(name: ThemeCode) {
  const load = pairs[name];
  if (!load) return highlightCode(sample, 'typescript');
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] =
    await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript')
    ]);
  const highlighter = await createHighlighterCore({
    themes: load() as Parameters<typeof createHighlighterCore>[0]['themes'],
    langs: [import('shiki/langs/typescript.mjs')],
    engine: createJavaScriptRegexEngine()
  });
  try {
    return highlighter.codeToHtml(sample, {
      lang: 'typescript',
      themes: { ...themeCodes[name].shiki },
      defaultColor: false
    });
  } finally {
    highlighter.dispose();
  }
}

const { data: initial } = await useAsyncData('demo-theme-preview', () =>
  highlight(defaults.code)
);
const highlighted = ref(initial.value ?? '');
watch(
  () => selection.code,
  async (name) => {
    const html = await highlight(name);
    // A slower load must not replace the pair picked after it.
    if (selection.code === name) highlighted.value = html;
  }
);
</script>

<template>
  <div class="not-typeset my-6 grid gap-4" data-demo-theme>
    <form
      class="grid grid-cols-2 items-end gap-3 sm:grid-cols-3"
      aria-label="Theme presets"
      @submit.prevent
      @reset.prevent="reset"
    >
      <label
        v-for="{ axis, label, names } in axes"
        :key="axis"
        class="grid min-w-0 gap-1 text-sm font-medium"
      >
        {{ label }}
        <select
          v-model="selection[axis]"
          :name="axis"
          class="h-9 min-w-0 rounded-md border bg-background px-2 text-sm font-normal"
        >
          <option v-for="name in names" :key="name" :value="name">
            {{ name }}
          </option>
        </select>
      </label>
      <UiButton
        type="reset"
        variant="outline"
        :disabled="!changed"
        class="col-span-full justify-self-start"
      >
        <Icon name="lucide:rotate-ccw" />
        Reset
      </UiButton>
    </form>

    <section
      aria-label="Theme preview"
      data-demo-theme-preview
      class="mx-auto grid w-full min-w-0 max-w-[var(--duxt-reading-width,var(--container-3xl))] gap-[calc(1rem*var(--duxt-density,1))] rounded-xl border bg-background p-4 font-sans text-foreground sm:p-6"
      :style="style"
    >
      <DuxtNavigation
        label="Example navigation"
        :items="[
          { title: 'Images', path: '/docs/images' },
          { title: 'Theme presets', path: '/docs/theme' }
        ]"
      />
      <div class="grid gap-2">
        <h2 class="text-2xl font-semibold">Harbour log</h2>
        <p class="text-sm text-muted-foreground">
          Berths, crates and arrivals of the fictional Harbour API.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton>Book a berth</UiButton>
        <UiButton variant="secondary">Reschedule</UiButton>
        <UiButton variant="outline">Details</UiButton>
        <UiButton variant="link">Read the log</UiButton>
        <UiBadge>New</UiBadge>
        <UiBadge variant="secondary">Draft</UiBadge>
      </div>

      <div
        class="rounded-xl border bg-card p-[calc(1rem*var(--duxt-density,1))] text-card-foreground"
      >
        <h3 class="font-semibold">North berth</h3>
        <p class="mt-1 text-sm text-muted-foreground">
          Twelve crates arrive at dawn.
        </p>
        <div class="mt-3 rounded-md bg-muted p-2 text-sm text-muted-foreground">
          Muted surface
        </div>
      </div>

      <div dir="ltr" class="min-w-0 overflow-hidden rounded-lg border bg-card">
        <!-- eslint-disable-next-line vue/no-v-html -- Shiki's own output, from
             the sample above. -->
        <div
          class="duxt-code-body [&_code]:font-mono [&_pre]:font-mono"
          v-html="highlighted"
        />
      </div>

      <DuxtJsonEditor
        v-model="body"
        aria-label="Request body"
        min-height="7rem"
      />
    </section>
  </div>
</template>
