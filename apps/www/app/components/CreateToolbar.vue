<script setup lang="ts">
import { createMessages } from '../create/messages';
import type { CreateMode, CreateView } from '../create/preview';
import { demoViews, siteViews } from '../create/views';

const props = defineProps<{ expanded: boolean }>();
const emit = defineEmits<{ expand: []; prepare: [view: CreateView] }>();
const view = defineModel<CreateView>('view', { required: true });
const mode = defineModel<CreateMode>('mode', { required: true });
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const expandLabel = computed(() =>
  props.expanded ? text.value.closePreview : text.value.fullPreview
);

// Warm the intended page, without loading every page the pointer crosses.
let pending: ReturnType<typeof setTimeout> | undefined;
function cancel() {
  clearTimeout(pending);
}
function prepare(name: CreateView) {
  cancel();
  if (name !== view.value)
    pending = setTimeout(() => emit('prepare', name), 150);
}
onUnmounted(cancel);
</script>

<template>
  <div class="toolbar shrink-0 border-b bg-card select-none">
    <div class="bar">
      <div
        role="group"
        :aria-label="text.preview"
        data-create-toggle="view"
        class="pages"
      >
        <div
          v-for="group in [siteViews, demoViews]"
          :key="group[0]"
          :role="group === demoViews ? 'group' : undefined"
          :aria-label="group === demoViews ? 'Demo' : undefined"
          class="choices rounded-lg bg-muted p-1"
        >
          <button
            v-for="name in group"
            :key="name"
            type="button"
            :data-create-choice="name"
            :aria-pressed="view === name"
            class="cursor-pointer rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
            @pointerenter="prepare(name)"
            @pointerleave="cancel"
            @focus="prepare(name)"
            @blur="cancel"
            @click="view = name"
          >
            {{ text[name] }}
          </button>
        </div>
      </div>
      <div class="actions flex items-center justify-end gap-1 sm:gap-2">
        <DuxtSegmented
          v-model="mode"
          data-create-toggle="mode"
          :label="text.previewMode"
          :options="[
            { value: 'light', label: text.light, icon: 'lucide:sun' },
            { value: 'dark', label: text.dark, icon: 'lucide:moon' }
          ]"
          class="gap-0 rounded-lg bg-muted p-1 [&>button]:px-2 sm:[&>button]:py-1.5"
        >
          <template #option="{ option }">
            <Icon :name="option.icon!" class="size-4" />
            <span class="sr-only">{{ option.label }}</span>
          </template>
        </DuxtSegmented>
        <UiButton
          type="button"
          variant="ghost"
          size="icon-sm"
          :aria-label="expandLabel"
          :title="expandLabel"
          @click="$emit('expand')"
        >
          <Icon :name="expanded ? 'lucide:minimize' : 'lucide:maximize'" />
        </UiButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  container: toolbar / inline-size;
}
.bar,
.pages,
.choices {
  display: flex;
  align-items: center;
}
.bar,
.pages {
  flex-wrap: wrap;
  gap: 0.5rem;
}
.bar {
  justify-content: space-between;
  padding: 0.5rem 0.75rem;
}
.choices {
  flex-wrap: wrap;
  font-size: 0.8125rem;
}
.choices button {
  min-height: 1.75rem;
  padding-inline: clamp(0.5rem, 1cqw, 0.875rem);
}
@container toolbar (width < 55rem) {
  .bar {
    padding: 0.375rem;
    gap: 0.375rem;
  }
  .pages {
    display: contents;
  }
  .choices {
    font-size: 0.75rem;
  }
  .choices button {
    padding-inline: 0.375rem;
  }
  .actions {
    margin-inline-start: auto;
  }
}
@container toolbar (width < 43rem) {
  .choices:first-child {
    flex-basis: 100%;
  }
  .choices button {
    flex: auto;
  }
  .choices:last-child {
    flex: 1 1 max-content;
  }
  .actions {
    flex-shrink: 0;
  }
}
@container toolbar (width < 27rem) {
  .choices {
    padding: 0.1875rem;
  }
  .choices button {
    min-height: 2rem;
    padding-inline: 0.25rem;
  }
  .actions {
    gap: 0.125rem;
  }
}
@container toolbar (width < 24rem) {
  .choices {
    font-size: 0.6875rem;
  }
  .choices button {
    padding-inline: 0.1875rem;
  }
}
</style>
