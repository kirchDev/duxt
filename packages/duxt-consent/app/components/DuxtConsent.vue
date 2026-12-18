<script setup lang="ts">
import type { Ref } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { ConfigProvider } from 'reka-ui';
import {
  duxtConsentDuration,
  duxtConsentPurposes,
  duxtConsentSelection,
  duxtConsentStorage
} from '../utils/consent';

/** The banner and the settings shared with the footer link. */
const props = defineProps<{
  choice: {
    open: Ref<boolean>;
    asked: Readonly<Ref<DuxtConsentService[]>>;
    save: (choices: Record<string, boolean>) => void;
  };
}>();
const { open, asked, save } = props.choice;

const { t, te, locale } = useI18n();
const duxt = useDuxtConfig();
const localeLink = useDuxtLink();
const direction = useDuxtDirection();
const consent = useDuxtConsent();

const purposeLabel = (purpose: DuxtConsentService['purpose']) =>
  purpose === 'analytics'
    ? t('duxt.consent.purpose.analytics')
    : t('duxt.consent.purpose.media');
const purposes = computed(() =>
  new Intl.ListFormat(locale.value).format(
    duxtConsentPurposes(asked.value).map(purposeLabel)
  )
);
const policy = computed(() => {
  const to = duxt.legal?.privacyPolicy;
  return to && { to, external: /^(?:https?:)?\/\//i.test(to) };
});

const text = (value: DuxtText) =>
  resolveDuxtText(value, locale.value, (key) =>
    te(key) ? t(key) : undefined
  ) as string;

const answerAll = (services: readonly DuxtConsentService[], allowed: boolean) =>
  save(duxtConsentSelection(services, () => allowed));

const draft = ref<Record<string, boolean>>({});
let opener: HTMLElement | null = null;
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    opener = document.activeElement as HTMLElement | null;
    draft.value = duxtConsentSelection(consent.services.value, consent.allowed);
  },
  { immediate: true }
);

const selected = (id: string) =>
  draft.value[id] ?? consent.allowed(id) === true;

function restoreFocus(event: Event) {
  if (open.value) {
    event.preventDefault();
    return;
  }
  if (!opener?.isConnected) return;
  event.preventDefault();
  opener.focus();
}

function finish(answer: () => void) {
  answer();
  open.value = false;
}

function storageSummary(cookies: readonly DuxtConsentCookie[]) {
  const notes = duxtConsentStorage(cookies).map(({ type, lifetime }) => {
    const kind =
      type === 'cookie' ? t('duxt.consent.cookie') : t('duxt.consent.storage');
    const duration =
      lifetime === 'session'
        ? t('duxt.consent.lifetime.session')
        : lifetime === 'unlimited'
          ? t('duxt.consent.lifetime.unlimited')
          : t('duxt.consent.lifetime.upTo', {
              duration: duxtConsentDuration(lifetime, locale.value)
            });
    return t('duxt.consent.retention', { kind, duration });
  });
  return notes.length
    ? new Intl.ListFormat(locale.value, { type: 'unit' }).format(notes)
    : t('duxt.consent.noStorage');
}

const frame = useTemplateRef<HTMLElement>('frame');
const banner = useTemplateRef<HTMLElement>('banner');

function updateRoom() {
  const { style } = document.documentElement;
  if (!frame.value || !banner.value) {
    style.removeProperty('--duxt-consent-room');
    return;
  }

  const column =
    document.querySelector('#duxt-main + footer') ??
    document.getElementById('duxt-main');
  const card = banner.value.getBoundingClientRect();
  let overlaps = true;
  if (column) {
    const { left, right } = column.getBoundingClientRect();
    const { paddingLeft, paddingRight } = getComputedStyle(column);
    overlaps =
      card.left < right - parseFloat(paddingRight) &&
      card.right > left + parseFloat(paddingLeft);
  }

  // Links in the card's path need clearance for the entire frame, including
  // its safe-area inset.
  const room = overlaps ? frame.value.getBoundingClientRect().height : 0;
  style.setProperty('--duxt-consent-room', `${room}px`);
}

watchPostEffect(updateRoom);
useEventListener('resize', updateRoom);
useResizeObserver([frame, banner], updateRoom, { box: 'border-box' });
const stopPageHook = useNuxtApp().hook('page:finish', updateRoom);
onScopeDispose(() => {
  stopPageHook();
  document.documentElement.style.removeProperty('--duxt-consent-room');
});
</script>

<template>
  <ConfigProvider :dir="direction">
    <div v-if="asked.length" ref="frame" class="duxt-consent-banner-frame">
      <section
        ref="banner"
        aria-labelledby="duxt-consent-title"
        data-duxt-consent
        class="duxt-consent-banner rounded-xl border bg-background p-4 text-foreground shadow-lg"
      >
        <h2 id="duxt-consent-title" class="font-semibold">
          {{ $t('duxt.footer.consent') }}
        </h2>
        <p class="mt-1 text-sm text-muted-foreground">
          {{
            $t('duxt.consent.banner', {
              purposes,
              settings: $t('duxt.footer.consent')
            })
          }}
          <NuxtLink
            v-if="policy"
            :to="localeLink(policy.to)"
            :target="policy.external ? '_blank' : undefined"
            :rel="policy.external ? 'noopener' : undefined"
            class="text-foreground underline underline-offset-4"
          >
            {{ $t('duxt.footer.legal.privacyPolicy') }}
          </NuxtLink>
        </p>

        <div class="duxt-consent-answers mt-4 grid gap-2">
          <UiButton class="rounded-full" @click="answerAll(asked, true)">
            {{ $t('duxt.consent.acceptAll') }}
          </UiButton>
          <UiButton class="rounded-full" @click="answerAll(asked, false)">
            {{ $t('duxt.consent.onlyNecessary') }}
          </UiButton>
          <UiButton class="rounded-full" @click="open = true">
            {{ $t('duxt.consent.choose') }}
          </UiButton>
        </div>
      </section>
    </div>

    <DuxtDialogDrawer
      v-model:open="open"
      breakpoint="(min-width: 768px)"
      :title="$t('duxt.footer.consent')"
      content-class="duxt-consent-dialog p-0"
      class="max-h-[90dvh] text-foreground"
      @close-auto-focus="restoreFocus"
    >
      <template #content="{ title, description, close }">
        <div class="duxt-consent-settings flex min-h-0 flex-col">
          <div class="duxt-consent-header shrink-0 space-y-2">
            <component :is="title">{{ $t('duxt.footer.consent') }}</component>
            <component :is="description">
              {{ $t('duxt.consent.dialog') }}
              <NuxtLink
                v-if="policy"
                :to="localeLink(policy.to)"
                :target="policy.external ? '_blank' : undefined"
                :rel="policy.external ? 'noopener' : undefined"
                class="text-foreground underline underline-offset-4"
                @click="policy.external || (open = false)"
              >
                {{ $t('duxt.footer.legal.privacyPolicy') }}
              </NuxtLink>
            </component>
          </div>
          <component
            :is="close"
            class="absolute top-3 end-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon name="lucide:x" class="size-5" />
            <span class="sr-only">{{ $t('duxt.consent.close') }}</span>
          </component>

          <div
            class="duxt-consent-list min-h-0 overflow-y-auto rounded-lg border"
          >
            <UiCollapsible class="duxt-consent-row">
              <UiCollapsibleTrigger
                class="duxt-consent-trigger flex w-full items-center gap-3 text-start text-sm"
              >
                <Icon name="lucide:chevron-right" class="size-4 shrink-0" />
                <span class="flex-1 font-semibold">
                  {{ $t('duxt.consent.necessary.title') }}
                </span>
                <span class="shrink-0 text-xs text-muted-foreground">
                  {{ $t('duxt.consent.necessary.active') }}
                </span>
              </UiCollapsibleTrigger>
              <UiCollapsibleContent
                class="duxt-consent-details text-sm text-muted-foreground"
              >
                {{ $t('duxt.consent.necessary.details') }}
              </UiCollapsibleContent>
            </UiCollapsible>

            <UiCollapsible
              v-for="(service, index) in consent.services.value"
              :key="service.id"
              class="duxt-consent-row border-t"
            >
              <div class="flex items-center">
                <UiCollapsibleTrigger
                  class="duxt-consent-trigger duxt-consent-service flex min-w-0 flex-1 items-center gap-3 text-start text-sm"
                >
                  <Icon name="lucide:chevron-right" class="size-4 shrink-0" />
                  <span class="duxt-consent-label min-w-0">
                    <span
                      :id="`duxt-consent-service-${index}`"
                      class="block font-semibold"
                    >
                      {{ service.name }}
                    </span>
                    <span
                      :id="`duxt-consent-purpose-${index}`"
                      class="block text-xs text-muted-foreground"
                    >
                      {{ purposeLabel(service.purpose) }}
                    </span>
                  </span>
                </UiCollapsibleTrigger>
                <UiSwitch
                  class="duxt-consent-switch"
                  :model-value="selected(service.id)"
                  :aria-labelledby="`duxt-consent-service-${index}`"
                  :aria-describedby="`duxt-consent-purpose-${index}`"
                  @update:model-value="draft[service.id] = $event"
                />
              </div>

              <UiCollapsibleContent
                class="duxt-consent-details text-sm text-muted-foreground"
              >
                <p>{{ text(service.description) }}</p>
                <dl class="duxt-consent-metadata grid gap-2">
                  <div>
                    <dt class="font-medium text-foreground">
                      {{ $t('duxt.consent.provider') }}
                    </dt>
                    <dd>{{ text(service.provider) }}</dd>
                  </div>
                  <div>
                    <dt class="font-medium text-foreground">
                      {{ $t('duxt.consent.cookies') }}
                    </dt>
                    <dd>{{ storageSummary(service.cookies) }}</dd>
                  </div>
                </dl>
              </UiCollapsibleContent>
            </UiCollapsible>
          </div>

          <div
            class="duxt-consent-answers duxt-consent-settings-answers grid shrink-0 gap-2"
          >
            <UiButton
              @click="finish(() => answerAll(consent.services.value, true))"
            >
              {{ $t('duxt.consent.acceptAll') }}
            </UiButton>
            <UiButton
              @click="finish(() => answerAll(consent.services.value, false))"
            >
              {{ $t('duxt.consent.onlyNecessary') }}
            </UiButton>
            <UiButton
              @click="
                finish(() =>
                  save(duxtConsentSelection(consent.services.value, selected))
                )
              "
            >
              {{ $t('duxt.consent.save') }}
            </UiButton>
          </div>
        </div>
      </template>
    </DuxtDialogDrawer>
  </ConfigProvider>
</template>

<style>
:root:has(.duxt-consent-banner-frame) {
  scroll-padding-bottom: var(--duxt-consent-room);
}

/* Keep the rule and links next to the content. The space below them belongs
   to the content column so a sticky docs sidebar stays in place. */
body:has(.duxt-consent-banner-frame) #duxt-main + footer,
body:has(.duxt-consent-banner-frame):not(:has(#duxt-main + footer)) {
  padding-bottom: var(--duxt-consent-room);
}

.duxt-consent-banner-frame {
  position: fixed;
  inset: auto 0 0;
  z-index: 40;
  padding: 0.75rem;
  padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
  pointer-events: none;
}

.duxt-consent-banner {
  margin-inline: auto;
  max-height: 75dvh;
  overflow-y: auto;
  pointer-events: auto;
}

.duxt-consent-settings {
  gap: calc(var(--spacing) * 4);
  padding: calc(var(--spacing) * 4);
  padding-bottom: max(calc(var(--spacing) * 4), env(safe-area-inset-bottom));
}

.duxt-consent-settings-answers {
  grid-auto-rows: 1fr;
}

.duxt-consent-header {
  padding-inline-end: calc(var(--spacing) * 6);
}

.duxt-consent-list {
  overscroll-behavior: contain;
}

.duxt-consent-row:hover,
.duxt-consent-row[data-state='open'] {
  background: color-mix(in oklab, var(--muted) 50%, transparent);
}

.duxt-consent-trigger {
  min-height: calc(var(--spacing) * 16);
  padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
  cursor: pointer;
  overflow-wrap: anywhere;
}

.duxt-consent-service {
  padding-inline-end: calc(var(--spacing) * 2);
}

.duxt-consent-switch {
  margin-inline-end: calc(var(--spacing) * 4);
}

.duxt-consent-details {
  padding-inline: calc(var(--spacing) * 4);
  padding-bottom: calc(var(--spacing) * 3);
  overflow-wrap: anywhere;
}

.duxt-consent-metadata {
  margin-top: calc(var(--spacing) * 2);
}

.duxt-consent-trigger:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: -2px;
}

.duxt-consent-trigger[dir='rtl'] > :first-child,
[dir='rtl'] .duxt-consent-trigger > :first-child {
  scale: -1 1;
}

.duxt-consent-trigger[aria-expanded='true'] > :first-child {
  rotate: 90deg;
  scale: 1;
}

.duxt-consent-answers button {
  height: auto;
  min-height: 2.5rem;
  padding-inline: 0.5rem;
  white-space: normal;
}

@media (width >= 40rem) {
  .duxt-consent-banner .duxt-consent-answers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (width >= 768px) {
  .duxt-consent-banner-frame {
    padding: 1.25rem;
    padding-bottom: max(1.25rem, env(safe-area-inset-bottom));
  }

  .duxt-consent-banner {
    max-width: 32rem;
    margin-right: 0;
  }

  .duxt-consent-dialog {
    max-width: min(36rem, 100% - 2rem);
  }

  .duxt-consent-label {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.5rem;
  }

  .duxt-consent-settings {
    container: consent-settings / inline-size;
    padding: calc(var(--spacing) * 6);
  }
}

@container consent-settings (width >= 24rem) {
  .duxt-consent-settings-answers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
