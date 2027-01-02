<script setup lang="ts">
import { useEyeDropper } from '@vueuse/core';
import { readableOn } from '@duxt/lib/theme-color';
import {
  themeAccents,
  themeBases,
  type ThemeModes,
  type ThemeTokens
} from '@duxt/lib/theme-presets';
import { colourHex } from '../create/colours';
import { createMessages, fillMessage } from '../create/messages';
import type { CreateMode } from '../create/preview';
import {
  createChoices,
  type CreateDraft,
  type CreateProblem
} from '../create/selection';

const props = defineProps<{
  axis: 'base' | 'accent';
  mode: CreateMode;
  tokens: ThemeModes<ThemeTokens>;
  problem?: CreateProblem;
}>();
const draft = defineModel<CreateDraft>({ required: true });
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const custom = computed(() =>
  props.axis === 'base' ? draft.value.customBase : draft.value.custom
);
const isCustom = computed(() => draft.value[props.axis] === 'custom');
const folded = ref(false);
const expanded = computed(() => isCustom.value && !folded.value);
watch(draft, () => {
  folded.value = false;
});

const choices = computed(() =>
  props.axis === 'base'
    ? createChoices.base.map((name) => ({
        name,
        label: name,
        colour: themeBases[name].light.ring ?? 'oklch(0.708 0 0)',
        pick: () => (draft.value.base = name)
      }))
    : createChoices.accent.map((name) => ({
        name,
        label: name === 'none' ? text.value.none : name,
        colour: name === 'none' ? undefined : themeAccents[name][props.mode],
        pick: () => (draft.value.accent = name)
      }))
);
const modes = ['light', 'dark'] as const;
const fallback = {
  base: { light: '#ffffff', dark: '#0a0a0a' },
  accent: { light: '#171717', dark: '#e5e5e5' }
};

function customise() {
  if (isCustom.value) {
    folded.value = !folded.value;
    return;
  }
  folded.value = false;
  // Start with the visible colours so changing just one mode is enough.
  if (!custom.value.light && !custom.value.dark) {
    const key = props.axis === 'base' ? 'background' : 'primary';
    for (const mode of modes)
      custom.value[mode] =
        colourHex(props.tokens[mode][key] ?? '') ?? fallback[props.axis][mode];
  }
  draft.value[props.axis] = 'custom';
}

const { isSupported, open } = useEyeDropper();
// The server cannot tell which browser will open the picker.
const canSample = ref(false);
onMounted(() => {
  canSample.value = isSupported.value;
});
async function sample(mode: CreateMode) {
  const values = custom.value;
  try {
    const picked = await open();
    if (picked) values[mode] = picked.sRGBHex;
  } catch (error) {
    // Escape cancels a sample. If the browser denies screen access, the
    // adjacent native picker and editable value still work.
    if (!(error instanceof DOMException && error.name === 'AbortError'))
      canSample.value = false;
  }
}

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
</script>

<template>
  <div :data-create-axis="axis" class="grid min-w-0">
    <span class="text-xs font-medium">{{ text[axis] }}</span>
    <div
      role="group"
      :aria-label="text[axis]"
      class="mt-2 grid grid-cols-3 gap-1.5"
    >
      <button
        v-for="item in choices"
        :key="item.name"
        type="button"
        class="choice"
        :aria-label="item.label"
        :aria-pressed="draft[axis] === item.name"
        @click="item.pick"
      >
        <span
          v-if="item.colour"
          class="grid size-3.5 shrink-0 place-items-center rounded-full"
          :style="{
            backgroundColor: item.colour,
            color: readableOn(item.colour)
          }"
        >
          <Icon
            v-if="draft[axis] === item.name"
            name="lucide:check"
            class="size-3"
          />
        </span>
        <Icon v-else name="lucide:circle-slash" class="size-3.5 shrink-0" />
        <span class="capitalize">{{ item.label }}</span>
      </button>
      <button
        type="button"
        class="choice"
        :aria-pressed="isCustom"
        :aria-expanded="expanded"
        :aria-controls="`create-${axis}-colours`"
        @click="customise"
      >
        {{ text.custom }}
        <Icon
          name="lucide:chevron-down"
          class="size-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-300"
          :class="{ 'rotate-180': expanded }"
        />
      </button>
    </div>

    <!-- Match the response panel in the landing page's API example. -->
    <div
      :id="`create-${axis}-colours`"
      :inert="!expanded"
      :aria-hidden="!expanded"
      class="grid min-w-0 motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-out"
      :class="
        expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      "
    >
      <div class="min-h-0 overflow-clip">
        <div class="grid gap-1.5 pt-3">
          <div
            v-for="name of modes"
            :key="name"
            class="flex items-center gap-2"
          >
            <label
              :for="`create-${axis}-${name}`"
              class="w-12 shrink-0 text-xs"
              >{{ text[name] }}</label
            >
            <label
              class="relative size-7 shrink-0 rounded-md border border-foreground/15 has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2"
              :style="{ backgroundColor: colourHex(custom[name]) }"
            >
              <input
                type="color"
                class="absolute inset-0 size-full cursor-pointer opacity-0"
                :value="colourHex(custom[name]) ?? fallback[axis][name]"
                :aria-label="`${text[axis]} · ${text[name]}`"
                @input="
                  custom[name] = ($event.target as HTMLInputElement).value
                "
              />
            </label>
            <UiInput
              :id="`create-${axis}-${name}`"
              v-model="custom[name]"
              :name="`${axis}-${name}`"
              autocomplete="off"
              spellcheck="false"
              dir="ltr"
              maxlength="256"
              :placeholder="fallback[axis][name]"
              :aria-invalid="problem?.modes.includes(name) || undefined"
              :aria-describedby="`create-${axis}-hint create-${axis}-problem`"
              class="h-8 min-w-0 flex-1 px-2 font-mono md:text-xs"
            />
            <UiButton
              v-if="canSample"
              type="button"
              variant="ghost"
              size="icon-sm"
              :aria-label="`${text.sample} · ${text[axis]} · ${text[name]}`"
              :title="text.sample"
              @click="sample(name)"
            >
              <Icon name="lucide:pipette" class="size-4" />
            </UiButton>
          </div>
          <p
            :id="`create-${axis}-hint`"
            class="text-xs text-pretty text-muted-foreground"
          >
            {{ axis === 'base' ? text.baseHint : text.customHint }}
          </p>
        </div>
      </div>
    </div>
    <p
      :id="`create-${axis}-problem`"
      role="status"
      class="mt-2 text-xs text-pretty empty:hidden"
    >
      <span v-if="problem">{{ explain(problem) }} {{ text.kept }}</span>
    </p>
  </div>
</template>

<style scoped>
.choice {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  padding: 0.375rem 0.125rem;
  min-height: 2.125rem;
  font-size: 0.75rem;
  line-height: 1.15;
  cursor: pointer;
  background: var(--background);
  color: var(--muted-foreground);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
.choice:hover {
  background: var(--muted);
  color: var(--foreground);
}
.choice[aria-pressed='true'] {
  background: var(--muted);
  border-color: var(--foreground);
  color: var(--foreground);
  font-weight: 500;
}
.choice:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 1px;
}
</style>
