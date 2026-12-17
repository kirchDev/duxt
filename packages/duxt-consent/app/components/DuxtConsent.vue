<script setup lang="ts">
import type { Ref } from 'vue';
import { useElementSize, useMediaQuery } from '@vueuse/core';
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
const desktop = useMediaQuery('(min-width: 40rem)');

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

/** Room below the page, so the banner never covers its end or the focus. */
const banner = useTemplateRef<HTMLElement>('banner');
const { height } = useElementSize(banner, undefined, { box: 'border-box' });
watchEffect(() => {
  const room = asked.value.length ? `${height.value}px` : '';
  document.body.style.paddingBottom = room;
  document.documentElement.style.scrollPaddingBottom = room;
});
</script>

<template>
  <ConfigProvider :dir="direction">
    <div v-if="asked.length" ref="banner" class="duxt-consent-banner-frame">
      <section
        aria-labelledby="duxt-consent-title"
        data-duxt-consent
        class="duxt-consent-banner mx-auto rounded-xl border bg-background p-4 text-foreground shadow-lg"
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

    <UiSheet v-model:open="open">
      <UiSheetContent
        :side="desktop ? 'right' : 'bottom'"
        :close-label="$t('duxt.consent.close')"
        class="duxt-consent-sheet text-foreground"
        @close-auto-focus="restoreFocus"
      >
        <UiSheetHeader class="duxt-consent-header text-start">
          <UiSheetTitle>{{ $t('duxt.footer.consent') }}</UiSheetTitle>
          <UiSheetDescription>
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
          </UiSheetDescription>
        </UiSheetHeader>

        <div class="duxt-consent-list overflow-y-auto">
          <div class="overflow-hidden rounded-lg border">
            <UiCollapsible>
              <UiCollapsibleTrigger
                class="duxt-consent-trigger flex w-full items-center gap-3 p-3 text-start text-sm"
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
                class="duxt-consent-details pb-3 text-sm text-muted-foreground"
              >
                {{ $t('duxt.consent.necessary.details') }}
              </UiCollapsibleContent>
            </UiCollapsible>

            <UiCollapsible
              v-for="(service, index) in consent.services.value"
              :key="service.id"
              class="border-t"
            >
              <div class="flex items-center">
                <UiCollapsibleTrigger
                  class="duxt-consent-trigger flex min-w-0 flex-1 items-center gap-3 p-3 text-start text-sm"
                >
                  <Icon name="lucide:chevron-right" class="size-4 shrink-0" />
                  <span class="min-w-0">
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
                class="duxt-consent-details pb-3 text-sm text-muted-foreground"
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
        </div>

        <UiSheetFooter>
          <div class="duxt-consent-answers grid gap-2">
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
        </UiSheetFooter>
      </UiSheetContent>
    </UiSheet>
  </ConfigProvider>
</template>

<style>
.duxt-consent-banner-frame {
  position: fixed;
  inset: auto 0 0;
  z-index: 40;
  padding: 0.75rem;
  padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
  pointer-events: none;
}

.duxt-consent-banner {
  max-width: 36rem;
  max-height: 75dvh;
  overflow-y: auto;
  pointer-events: auto;
}

.duxt-consent-sheet[data-slot='sheet-content'] {
  max-height: 90dvh;
  gap: 0;
  padding-bottom: env(safe-area-inset-bottom);
}

.duxt-consent-sheet [data-slot='sheet-footer'] {
  display: block;
}

.duxt-consent-header {
  padding-inline-end: 3rem;
}

.duxt-consent-switch {
  margin-inline-end: 0.75rem;
}

.duxt-consent-list {
  padding: 0 1rem;
  overscroll-behavior: contain;
}

.duxt-consent-trigger {
  cursor: pointer;
  overflow-wrap: anywhere;
}

.duxt-consent-trigger:hover {
  background: var(--accent);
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

.duxt-consent-details {
  padding-inline: 2.5rem 0.75rem;
  overflow-wrap: anywhere;
}

.duxt-consent-metadata {
  margin-top: 0.5rem;
}

.duxt-consent-answers button {
  height: auto;
  min-height: 2.5rem;
  padding-inline: 0.5rem;
  white-space: normal;
}

@media (width >= 40rem) {
  .duxt-consent-answers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .duxt-consent-sheet[data-slot='sheet-content'] {
    width: min(100%, 32rem);
    max-width: none;
    max-height: none;
  }
}
</style>
