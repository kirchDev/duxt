<script setup lang="ts">
import { createMessages } from '../create/messages';
import type { useCreateEditor } from '../create/editor';
import { createChoices } from '../create/selection';

const props = defineProps<{
  editor: ReturnType<typeof useCreateEditor>;
}>();
const {
  draft,
  selection,
  tokens,
  problems,
  mode,
  preset,
  invalid,
  open,
  reset,
  shuffle,
  shareUrl
} = props.editor;
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));

const selectors = [
  { axis: 'body', icon: 'lucide:type' },
  { axis: 'heading', icon: 'lucide:heading' },
  { axis: 'codeFont', icon: 'lucide:code-xml' },
  { axis: 'code', icon: 'lucide:palette' }
] as const;
const layout = ['readingWidth', 'density', 'activeItem'] as const;
function display(axis: string, name: string) {
  if (axis === 'codeFont')
    return name === 'jetbrains-mono'
      ? 'JetBrains Mono'
      : name === 'geist-mono'
        ? 'Geist Mono'
        : 'System Mono';
  return name.replace('github', 'GitHub').replaceAll('-', ' ');
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col [&_button]:select-none">
    <div class="flex items-center gap-1 border-b ps-4 pe-2 py-2.5 max-md:pe-12">
      <div class="me-auto text-sm font-semibold tracking-tight">
        <slot>
          <h1>{{ text.title }}</h1>
        </slot>
      </div>
      <UiButton
        v-for="action in [
          { label: text.shuffle, icon: 'lucide:shuffle', run: shuffle },
          { label: text.reset, icon: 'lucide:rotate-ccw', run: reset }
        ]"
        :key="action.icon"
        type="button"
        variant="ghost"
        size="icon-sm"
        :aria-label="action.label"
        :title="action.label"
        @click="action.run"
      >
        <Icon :name="action.icon" class="size-4" />
      </UiButton>
    </div>

    <form
      :aria-label="text.controls"
      class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      @submit.prevent
    >
      <div class="grid gap-4 border-b px-3 py-3">
        <CreateColours
          v-for="axis of ['base', 'accent'] as const"
          :key="axis"
          v-model="draft"
          :axis="axis"
          :tokens="tokens"
          :mode="mode"
          :problem="problems[axis]"
        />
      </div>

      <div data-create-axis="radius" class="grid gap-2 border-b px-4 py-3">
        <span class="text-xs font-medium">{{ text.radius }}</span>
        <DuxtSegmented
          v-model="draft.radius"
          :label="text.radius"
          :options="
            createChoices.radius.map((value) => ({
              value,
              label: value === 'none' ? text.none : value
            }))
          "
          class="gap-0 rounded-lg bg-muted p-1 [&>button]:flex-1 [&>button]:flex-col [&>button]:justify-center [&>button]:gap-1 [&>button]:px-1 [&>button]:py-1.5 [&>button]:transition-none"
        >
          <template #option="{ option }">
            <span
              aria-hidden="true"
              class="size-3 border-t-2 border-s-2 border-current"
              :class="
                {
                  none: 'rounded-none',
                  sm: 'rounded-ss-sm',
                  md: 'rounded-ss-md',
                  lg: 'rounded-ss-xl'
                }[option.value]
              "
            />
            {{ option.label }}
          </template>
        </DuxtSegmented>
      </div>

      <CreateSection
        :label="text.typography"
        icon="lucide:type"
        data-create-section="typography"
      >
        <div class="grid gap-2 px-3 pt-1 pb-3">
          <div
            v-for="{ axis, icon } in selectors"
            :key="axis"
            :data-create-axis="axis"
          >
            <UiSelect v-model="draft[axis]">
              <UiSelectTrigger
                class="h-auto gap-2 rounded-lg bg-background/50 px-3 py-2 whitespace-normal"
                :aria-label="text[axis]"
              >
                <Icon
                  :name="icon"
                  class="size-4 shrink-0 text-muted-foreground"
                />
                <span class="me-auto grid min-w-0 gap-0.5 text-start">
                  <span class="text-xs text-muted-foreground">{{
                    text[axis]
                  }}</span>
                  <span class="text-[13px] leading-4 font-medium capitalize">{{
                    display(axis, draft[axis])
                  }}</span>
                </span>
              </UiSelectTrigger>
              <UiSelectContent>
                <UiSelectItem
                  v-for="value in createChoices[axis]"
                  :key="value"
                  :value="value"
                  class="capitalize"
                  >{{ display(axis, value) }}</UiSelectItem
                >
              </UiSelectContent>
            </UiSelect>
          </div>
        </div>
      </CreateSection>
      <CreateSection
        :label="text.layout"
        icon="lucide:panels-top-left"
        data-create-section="layout"
      >
        <div class="grid gap-3 px-3 pt-1 pb-3">
          <div
            v-for="axis of layout"
            :key="axis"
            :data-create-axis="axis"
            class="grid min-w-0 gap-2"
          >
            <span class="px-1 text-xs font-medium">{{ text[axis] }}</span>
            <DuxtSegmented
              v-model="draft[axis]"
              :label="text[axis]"
              :options="
                createChoices[axis].map((value) => ({
                  value,
                  label: text[value]
                }))
              "
              class="gap-0 rounded-lg bg-muted p-1 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:flex-col [&>button]:justify-center [&>button]:gap-1 [&>button]:px-0.5 [&>button]:py-1.5 [&>button]:text-xs [&>button]:transition-none"
            >
              <template #option="{ option }">
                <span
                  aria-hidden="true"
                  class="grid h-4 w-8 place-items-center"
                >
                  <span
                    v-if="axis === 'activeItem'"
                    class="flex h-4 w-8 items-center rounded-sm px-1.5"
                    :class="
                      option.value === 'bar'
                        ? 'rounded-s-none border-s-2 border-current'
                        : 'bg-current/20'
                    "
                  >
                    <span class="h-0.5 w-full rounded-full bg-current" />
                  </span>
                  <span
                    v-else
                    class="grid"
                    :class="[
                      option.value === 'narrow'
                        ? 'w-3'
                        : option.value === 'wide'
                          ? 'w-8'
                          : 'w-5',
                      option.value === 'compact'
                        ? 'gap-px'
                        : option.value === 'relaxed'
                          ? 'gap-1'
                          : 'gap-0.5'
                    ]"
                  >
                    <span
                      v-for="i in 3"
                      :key="i"
                      class="h-0.5 rounded-full bg-current"
                    />
                  </span>
                </span>
                {{ option.label }}
              </template>
            </DuxtSegmented>
          </div>
        </div>
      </CreateSection>
    </form>

    <div class="grid shrink-0 grid-cols-1 gap-2 border-t bg-muted/30 p-3">
      <CreatePreset
        :preset="preset"
        :invalid="invalid"
        :share-url="shareUrl"
        @apply="open"
      />
      <CreateExport :selection="selection" />
    </div>
  </div>
</template>
