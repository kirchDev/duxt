<script setup lang="ts">
import { createMessages } from '../create/messages';
import {
  displayPreset,
  parsePreset,
  type CreatePreset
} from '../create/preset';

const props = defineProps<{
  preset: string;
  invalid: boolean;
  shareUrl: () => string;
}>();
const emit = defineEmits<{ apply: [value: CreatePreset] }>();
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
const { copy, copied } = useDuxtCopy();
const { copy: copyLink, copied: linkCopied } = useDuxtCopy();
// The common RGB formats fit in one line. A manually entered OKLCH
// expression can be much longer. Always copy its full, lossless form.
const command = computed(() => `--preset ${props.preset}`);
const shown = computed(() => displayPreset(props.preset));
const opened = ref(false);
const input = ref('');
const rejected = ref(false);

function apply() {
  const value = parsePreset(input.value);
  rejected.value = !value;
  if (!value) return;
  emit('apply', value);
  opened.value = false;
}
</script>

<template>
  <p v-if="invalid" role="alert" class="text-sm text-destructive">
    {{ text.badPreset }}
  </p>
  <button
    type="button"
    :title="shown === preset ? text.copyPreset : command"
    class="flex min-h-9 min-w-0 cursor-pointer items-center justify-between gap-1 rounded-md border bg-background/70 px-2.5 py-2 text-start transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    @click="copy(command)"
  >
    <span class="sr-only">{{ text.copyPreset }}</span>
    <code dir="ltr" class="min-w-0 text-xs wrap-anywhere select-text"
      ><span class="me-1 font-sans text-muted-foreground">--preset </span
      ><span data-create-preset>{{ shown }}</span></code
    >
    <Icon
      :name="copied ? 'lucide:check' : 'lucide:copy'"
      class="size-3.5 shrink-0"
    />
  </button>
  <div class="grid grid-cols-2 gap-2">
    <UiDialog v-model:open="opened">
      <UiDialogTrigger as-child>
        <UiButton
          type="button"
          variant="outline"
          size="sm"
          class="h-auto min-h-8 px-1 text-xs whitespace-normal"
          @click="
            input = '';
            rejected = false;
          "
        >
          <Icon name="lucide:folder-open" class="size-3.5" />
          {{ text.openPreset }}
        </UiButton>
      </UiDialogTrigger>
      <UiDialogContent class="grid-cols-1">
        <UiDialogHeader>
          <UiDialogTitle>{{ text.openPreset }}</UiDialogTitle>
          <UiDialogDescription>{{ text.presetHint }}</UiDialogDescription>
        </UiDialogHeader>
        <form class="grid min-w-0 gap-3" @submit.prevent="apply">
          <UiInput
            v-model="input"
            dir="ltr"
            class="font-mono"
            placeholder="--preset d3Rb"
            :aria-label="text.openPreset"
            :aria-invalid="rejected || undefined"
            :aria-describedby="rejected ? 'create-preset-error' : undefined"
            autocapitalize="off"
            autocomplete="off"
            spellcheck="false"
            @input="rejected = false"
          />
          <p
            v-if="rejected"
            id="create-preset-error"
            role="alert"
            class="text-sm text-destructive"
          >
            {{ text.badPreset }}
          </p>
          <UiButton
            type="submit"
            class="justify-self-end"
            :disabled="!input.trim()"
            >{{ text.apply }}</UiButton
          >
        </form>
      </UiDialogContent>
    </UiDialog>
    <UiButton
      type="button"
      variant="outline"
      size="sm"
      class="h-auto min-h-8 px-1 text-xs whitespace-normal"
      @click="copyLink(shareUrl())"
    >
      <Icon
        :name="linkCopied ? 'lucide:check' : 'lucide:link'"
        class="size-3.5"
      />
      {{ text.copyLink }}
    </UiButton>
  </div>
</template>
