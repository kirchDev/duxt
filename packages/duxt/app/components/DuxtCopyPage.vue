<script setup lang="ts">
import { duxtMarkdownPath } from '@duxt/utils/locale-path';

const props = defineProps<{
  path: string;
  title?: string;
  rawbody?: string;
}>();

const { t } = useI18n();
const localeLink = useDuxtLink();
const duxt = useDuxtConfig();
const notify = useDuxtToast();
const copying = ref(false);

const { copied, copy: copyText } = useDuxtCopy({
  // The button's own label turns into "Copied"; a toast would say it twice.
  toast: false,
  failureKey: 'duxt.page.copyFailed'
});

const markdownPath = computed(() =>
  duxtMarkdownPath(localeLink(props.path) ?? props.path)
);
const models = computed(() => duxt.copy?.models ?? []);

/** Use the browser origin so previews and custom domains send their own URLs. */
function prompt() {
  const url = `${window.location.origin}${markdownPath.value}`;

  return t('duxt.page.copy.prompt', { url, title: props.title ?? '' });
}

async function copy() {
  copying.value = true;
  try {
    // The same request-bound formatter as View as Markdown and MCP.
    const markdown = await $fetch<string>(markdownPath.value, {
      responseType: 'text'
    });
    return await copyText(markdown);
  } catch {
    notify.error(t('duxt.page.copyFailed'));
    return false;
  } finally {
    copying.value = false;
  }
}

function open(base: string) {
  window.open(
    `${base}${encodeURIComponent(prompt())}`,
    '_blank',
    'noopener,noreferrer'
  );
}

const interfaceLanguage = useDuxtInterfaceLanguage();
</script>

<template>
  <!-- `data-duxt-copy-page` is how `check:overflow` finds this control on a
       built page. It is not styling and not behaviour: matching on the utility
       classes instead would make any restyle silently stop checking anything,
       and matching on the button's own words would tie a gate to a translation
       string. `shrink-0` is deliberate — this holds a dropdown trigger and a
       link, and a squeezed control is worse than a wrapped one — so the row
       that carries it is the thing that has to give (see `[...slug].vue`). -->
  <div v-if="rawbody" class="shrink-0">
    <!-- A box of its own for the interface's direction: on the root it would
         turn round the margin the page gives the control. -->
    <div
      :data-duxt-copy-page="markdownPath"
      class="flex items-stretch"
      v-bind="interfaceLanguage"
    >
      <UiButton
        variant="outline"
        size="sm"
        class="gap-1.5 rounded-e-none border-e-0"
        :disabled="copying"
        @click="copy"
      >
        <Icon
          :name="copied ? 'lucide:check' : 'lucide:copy'"
          class="size-3.5"
        />
        {{ copied ? $t('duxt.code.copied') : $t('duxt.page.copy.label') }}
      </UiButton>

      <UiDropdownMenu>
        <UiDropdownMenuTrigger as-child>
          <UiButton
            variant="outline"
            size="sm"
            class="rounded-s-none px-1.5"
            :aria-label="$t('duxt.page.copy.more')"
          >
            <Icon name="lucide:chevron-down" class="size-3.5 opacity-60" />
          </UiButton>
        </UiDropdownMenuTrigger>

        <UiDropdownMenuContent align="end" class="w-56">
          <UiDropdownMenuItem as-child>
            <a
              :href="markdownPath"
              target="_blank"
              rel="noopener"
              class="gap-2"
            >
              <Icon name="lucide:file-code-2" class="size-4" />
              {{ $t('duxt.page.copy.view') }}
            </a>
          </UiDropdownMenuItem>

          <template v-if="models.length">
            <UiDropdownMenuSeparator />
            <UiDropdownMenuGroup>
              <UiDropdownMenuLabel>
                {{ $t('duxt.page.copy.assistants') }}
              </UiDropdownMenuLabel>

              <UiDropdownMenuItem
                v-for="model in models"
                :key="model.url"
                class="gap-2"
                @select="open(model.url)"
              >
                <Icon :name="model.icon" class="size-4" />
                {{ model.label }}
              </UiDropdownMenuItem>
            </UiDropdownMenuGroup>
          </template>
        </UiDropdownMenuContent>
      </UiDropdownMenu>
    </div>
  </div>
</template>
