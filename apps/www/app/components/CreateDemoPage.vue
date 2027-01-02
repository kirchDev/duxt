<script setup lang="ts">
import { createMessages } from '../create/messages';

const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const title = ref(text.value.pageExample);
const description = ref(text.value.summary);
const navigation = ref(true);
const { copied, copy } = useDuxtCopy({ toast: false });

function copyMarkdown() {
  const lines = ['---', `title: ${JSON.stringify(title.value.trim())}`];
  if (description.value.trim())
    lines.push(`description: ${JSON.stringify(description.value.trim())}`);
  if (!navigation.value) lines.push('navigation: false');
  return copy([...lines, '---', ''].join('\n'));
}
</script>

<template>
  <UiCard
    class="gap-[calc(1rem*var(--duxt-density,1))] p-[calc(1.25rem*var(--duxt-density,1))]"
  >
    <h2
      class="flex items-center justify-between gap-2 font-semibold tracking-tight"
    >
      {{ text.newPage }}
      <Icon name="lucide:file-plus-2" class="size-4 text-muted-foreground" />
    </h2>
    <form
      class="grid min-w-0 grid-cols-1 gap-4 text-sm"
      @submit.prevent="copyMarkdown"
    >
      <label class="grid gap-1.5 font-medium">
        {{ text.pageTitle }}
        <UiInput
          v-model="title"
          required
          class="bg-background/50 font-normal"
        />
      </label>
      <label class="grid gap-1.5 font-medium">
        {{ text.description }}
        <UiTextarea
          v-model="description"
          rows="3"
          class="resize-y bg-background/50 font-normal"
        />
      </label>
      <div class="flex items-center justify-between gap-3">
        <label for="demo-navigation" class="cursor-pointer">{{
          text.navigation
        }}</label>
        <UiSwitch id="demo-navigation" v-model="navigation" />
      </div>
      <UiButton type="submit" :disabled="!title.trim()" aria-live="polite">
        <Icon :name="copied ? 'lucide:check' : 'lucide:copy'" />
        {{ copied ? $t('duxt.code.copied') : text.copyMarkdown }}
      </UiButton>
    </form>
  </UiCard>
</template>
