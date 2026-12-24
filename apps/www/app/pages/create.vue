<script setup lang="ts">
import { themeAccents, themeBases } from '@duxt/lib/theme-presets';
import { createMessages, fillMessage } from '../create/messages';
import {
  accentCss,
  createCommand,
  createCssEntry,
  previewTokens,
  themeEntry
} from '../create/output';
import type { CreateMode } from '../create/preview';
import {
  acceptDraft,
  type CreateAxis,
  createChoices,
  createDefaults,
  createDraft,
  type CreateProblem,
  type CreateSelection,
  shuffleSelection
} from '../create/selection';

const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
useSeoMeta({
  title: () => text.value.title,
  description: () => text.value.intro
});

// Both live and end with this page: nothing is stored or put into the URL.
const draft = reactive(createDraft());
const accepted = shallowRef<CreateSelection>(createDefaults);
const problems = shallowRef<Partial<Record<CreateAxis, CreateProblem>>>({});
watch(
  draft,
  () => {
    const next = acceptDraft(accepted.value, draft);
    accepted.value = next.selection;
    problems.value = next.problems;
  },
  { flush: 'sync' }
);

const mode = ref<CreateMode>('light');
const colorMode = useColorMode();
onMounted(() => {
  if (colorMode.value === 'dark') mode.value = 'dark';
});

const reset = () => Object.assign(draft, createDraft());
const shuffle = () =>
  Object.assign(draft, createDraft(), shuffleSelection(accepted.value));

const custom = computed(() => draft.accent === 'custom');
const swatch = ({ light, dark }: { light?: string; dark?: string }) => ({
  background: `linear-gradient(90deg, ${light} 50%, ${dark} 50%)`
});
const swatches: Record<string, ReturnType<typeof swatch>> = {
  ...Object.fromEntries(
    Object.entries(themeBases).map(([name, { light, dark }]) => [
      name,
      // `neutral` sets nothing: this site has its values already.
      swatch({
        light: light.ring ?? 'var(--muted-foreground)',
        dark: dark.ring ?? 'var(--muted-foreground)'
      })
    ])
  ),
  ...Object.fromEntries(
    Object.entries(themeAccents).map(([name, modes]) => [name, swatch(modes)])
  )
};

const axes = computed(() =>
  (Object.keys(createChoices) as CreateAxis[]).map((axis) => ({
    axis,
    label: text.value[axis],
    options: [
      ...createChoices[axis].map((value) => ({
        value: value as string,
        label: value === 'none' ? text.value.none : value
      })),
      ...(axis === 'accent'
        ? [{ value: 'custom', label: text.value.custom }]
        : [])
    ],
    problem: problems.value[axis] && explain(problems.value[axis])
  }))
);

function explain(problem: CreateProblem) {
  const [first, second] = problem.modes.map((name) => text.value[name]);
  const modes = second
    ? fillMessage(text.value.and, { light: first!, dark: second })
    : first!;
  return fillMessage(text.value[problem.reason], {
    modes,
    ratio: problem.reason === 'contrast' ? problem.ratio : ''
  });
}
const invalidMode = (name: CreateMode) =>
  Boolean(
    problems.value.accent &&
    problems.value.accent.reason !== 'incomplete' &&
    problems.value.accent.modes.includes(name)
  );

const tokens = computed(() => previewTokens(accepted.value));
const entry = computed(() => themeEntry(accepted.value));
const css = computed(() => accentCss(accepted.value));
</script>

<template>
  <div class="mx-auto grid w-full max-w-[100rem] gap-8 px-4 py-10 lg:px-8">
    <header class="max-w-3xl">
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">
        {{ text.title }}
      </h1>
      <p class="mt-3 text-muted-foreground sm:text-lg">{{ text.intro }}</p>
    </header>

    <div class="grid items-start gap-6 xl:grid-cols-[19rem_minmax(0,1fr)]">
      <form
        :aria-label="text.controls"
        class="grid min-w-0 gap-5 rounded-xl border bg-card p-4 md:max-xl:grid-cols-2"
        @submit.prevent
      >
        <div
          v-for="{ axis, label, options, problem } in axes"
          :key="axis"
          class="grid min-w-0 content-start gap-2"
          :data-create-axis="axis"
        >
          <span aria-hidden="true" class="text-sm font-medium">{{
            label
          }}</span>
          <DuxtSegmented
            v-model="draft[axis] as string"
            :label="label"
            :options="options"
            tone="flat"
            class="-ms-1 flex-wrap"
          >
            <template #option="{ option }">
              <span
                v-if="
                  (axis === 'base' || axis === 'accent') &&
                  swatches[option.value]
                "
                aria-hidden="true"
                class="size-3 rounded-full border"
                :style="swatches[option.value]"
              />
              {{ option.label }}
            </template>
          </DuxtSegmented>

          <div v-if="axis === 'accent' && custom" class="grid gap-2">
            <p id="create-custom-hint" class="text-xs text-muted-foreground">
              {{ text.customHint }}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <label
                v-for="name in ['light', 'dark'] as const"
                :key="name"
                class="grid min-w-0 gap-1 text-xs font-medium"
              >
                {{ text[name] }}
                <UiInput
                  v-model="draft.custom[name]"
                  :name="`accent-${name}`"
                  autocomplete="off"
                  spellcheck="false"
                  dir="ltr"
                  :placeholder="name === 'light' ? '#4f46e5' : '#818cf8'"
                  :aria-invalid="invalidMode(name) || undefined"
                  aria-describedby="create-custom-hint create-accent-problem"
                  class="font-mono"
                />
              </label>
            </div>
          </div>
          <!-- In the page before it has a text, or no reader hears the first. -->
          <p
            :id="`create-${axis}-problem`"
            role="status"
            class="text-xs text-pretty"
          >
            <template v-if="problem">
              <span class="font-medium">{{ problem }}</span>
              {{ text.kept }}
            </template>
          </p>
        </div>

        <div class="flex flex-wrap gap-2 self-end">
          <UiButton type="button" @click="shuffle">
            <Icon name="lucide:shuffle" />
            {{ text.shuffle }}
          </UiButton>
          <UiButton type="button" variant="outline" @click="reset">
            <Icon name="lucide:rotate-ccw" />
            {{ text.reset }}
          </UiButton>
        </div>
      </form>

      <CreatePreview
        v-model:mode="mode"
        :tokens="tokens"
        :code="accepted.code"
      />
    </div>

    <section aria-labelledby="create-output" class="grid max-w-3xl gap-4">
      <h2 id="create-output" class="text-2xl font-semibold tracking-tight">
        {{ text.output }}
      </h2>
      <p class="text-muted-foreground">{{ text.outputIntro }}</p>
      <CreateOutput :name="text.command" :code="createCommand" />
      <p class="text-muted-foreground">{{ text.entry }}</p>
      <CreateOutput name="app/app.config.ts" :code="entry" />
      <template v-if="css">
        <h3 class="text-lg font-semibold">{{ text.css }}</h3>
        <p class="text-muted-foreground">{{ text.entryCustom }}</p>
        <CreateOutput name="app/assets/css/main.css" :code="css" />
        <p class="text-muted-foreground">{{ text.cssEntry }}</p>
        <CreateOutput name="nuxt.config.ts" :code="createCssEntry" />
      </template>
    </section>
  </div>
</template>
