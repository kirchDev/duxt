<script setup lang="ts">
import { createMessages } from '../create/messages';
import {
  customCss,
  createCommand,
  createCssEntry,
  extraOptions,
  themeEntry
} from '../create/output';
import type { CreateSelection } from '../create/selection';

const props = defineProps<{
  selection: CreateSelection;
}>();
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const css = computed(() => customCss(props.selection));
</script>

<template>
  <UiDialog>
    <UiDialogTrigger as-child>
      <UiButton
        type="button"
        class="min-w-0 bg-foreground text-background hover:bg-foreground/90"
      >
        <Icon name="lucide:code-xml" />
        {{ text.getCode }}
      </UiButton>
    </UiDialogTrigger>
    <UiDialogContent
      class="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-2xl"
    >
      <UiDialogHeader class="pe-5">
        <UiDialogTitle>{{ text.output }}</UiDialogTitle>
        <UiDialogDescription>{{
          extraOptions(selection).length
            ? text.outputAdvanced
            : text.outputIntro
        }}</UiDialogDescription>
      </UiDialogHeader>
      <CreateOutput :name="text.command" :code="createCommand" />
      <p class="text-sm text-muted-foreground">{{ text.entry }}</p>
      <CreateOutput name="app/app.config.ts" :code="themeEntry(selection)" />
      <template v-if="css">
        <h3 class="font-semibold">{{ text.css }}</h3>
        <p class="text-sm text-muted-foreground">
          {{
            typeof selection.base === 'string'
              ? text.entryCustom
              : text.entryBase
          }}
        </p>
        <CreateOutput name="app/assets/css/main.css" :code="css" />
        <p class="text-sm text-muted-foreground">{{ text.cssEntry }}</p>
        <CreateOutput name="nuxt.config.ts" :code="createCssEntry" />
      </template>
    </UiDialogContent>
  </UiDialog>
</template>
