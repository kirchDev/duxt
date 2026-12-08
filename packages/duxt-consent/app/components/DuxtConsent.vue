<script setup lang="ts">
import type { Ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { ConfigProvider } from 'reka-ui';

/** The banner, and the dialog behind it and behind the footer link. */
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

const names = computed(() =>
  new Intl.ListFormat(locale.value).format(asked.value.map(({ name }) => name))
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
  save(Object.fromEntries(services.map(({ id }) => [id, allowed])));

/** The switches, which count only once they are saved. */
const draft = ref<Record<string, boolean>>({});
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    draft.value = Object.fromEntries(
      consent.services.value.map(({ id }) => [id, consent.allowed(id) === true])
    );
  },
  { immediate: true }
);

const groups = computed(() =>
  (
    [
      ['analytics', t('duxt.consent.purpose.analytics')],
      ['media', t('duxt.consent.purpose.media')]
    ] as const
  )
    .map(([purpose, label]) => ({
      purpose,
      label,
      services: consent.services.value.filter(
        (service) => service.purpose === purpose
      )
    }))
    .filter(({ services }) => services.length)
);

function setGroup(services: DuxtConsentService[], allowed: boolean) {
  for (const { id } of services) draft.value[id] = allowed;
}

function finish(answer: () => void) {
  answer();
  open.value = false;
}

function cookieNote({ type, lifetime }: DuxtConsentCookie) {
  const kind =
    type === 'cookie' ? t('duxt.consent.cookie') : t('duxt.consent.storage');
  const until =
    lifetime === 'session'
      ? t('duxt.consent.lifetime.session')
      : lifetime === 'unlimited'
        ? t('duxt.consent.lifetime.unlimited')
        : duxtConsentDuration(lifetime, locale.value);
  return `${kind}, ${until}`;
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
    <section
      v-if="asked.length"
      ref="banner"
      aria-labelledby="duxt-consent-title"
      data-duxt-consent
      class="duxt-consent-banner fixed inset-x-0 bottom-0 z-40 overflow-y-auto border-t bg-background text-foreground shadow-lg"
    >
      <div
        class="duxt-consent-body mx-auto flex w-full max-w-(--duxt-container-width) flex-col gap-4 px-4 pt-4 lg:px-8"
      >
        <div class="flex-1 text-sm">
          <h2 id="duxt-consent-title" class="font-semibold">
            {{ $t('duxt.footer.consent') }}
          </h2>
          <p class="mt-1 text-muted-foreground">
            {{
              $t('duxt.consent.banner', {
                services: names,
                settings: $t('duxt.footer.consent')
              })
            }}
            <NuxtLink
              v-if="policy"
              :to="localeLink(policy.to)"
              :target="policy.external ? '_blank' : undefined"
              :rel="policy.external ? 'noopener' : undefined"
              class="text-foreground underline underline-offset-4"
              >{{ $t('duxt.footer.legal.privacyPolicy') }}</NuxtLink
            >
          </p>
        </div>
        <!-- Three answers of equal weight: same variant, size and width. -->
        <div class="duxt-consent-answers grid gap-2">
          <UiButton variant="outline" @click="answerAll(asked, true)">
            {{ $t('duxt.consent.acceptAll') }}
          </UiButton>
          <UiButton variant="outline" @click="answerAll(asked, false)">
            {{ $t('duxt.consent.onlyNecessary') }}
          </UiButton>
          <UiButton variant="outline" @click="open = true">
            {{ $t('duxt.consent.choose') }}
          </UiButton>
        </div>
      </div>
    </section>

    <UiDialog v-model:open="open">
      <UiDialogContent
        :show-close-button="false"
        class="duxt-consent-dialog overflow-y-auto p-4"
      >
        <UiDialogHeader class="pe-8 text-start">
          <UiDialogTitle>{{ $t('duxt.footer.consent') }}</UiDialogTitle>
          <UiDialogDescription>
            {{ $t('duxt.consent.dialog') }}
            <NuxtLink
              v-if="policy"
              :to="localeLink(policy.to)"
              :target="policy.external ? '_blank' : undefined"
              :rel="policy.external ? 'noopener' : undefined"
              class="text-foreground underline underline-offset-4"
              @click="policy.external || (open = false)"
              >{{ $t('duxt.footer.legal.privacyPolicy') }}</NuxtLink
            >
          </UiDialogDescription>
        </UiDialogHeader>

        <section
          v-for="group in groups"
          :key="group.purpose"
          :aria-labelledby="`duxt-consent-${group.purpose}`"
          class="min-w-0 rounded-lg border"
        >
          <div class="flex items-center justify-between gap-4 p-3">
            <h3
              :id="`duxt-consent-${group.purpose}`"
              class="text-sm font-semibold"
            >
              {{ group.label }}
            </h3>
            <UiSwitch
              :aria-labelledby="`duxt-consent-${group.purpose}`"
              :model-value="group.services.every(({ id }) => draft[id])"
              @update:model-value="setGroup(group.services, $event)"
            />
          </div>
          <div
            v-for="service in group.services"
            :key="service.id"
            class="border-t p-3 text-sm"
          >
            <div class="flex items-center justify-between gap-4">
              <h4 :id="`duxt-consent-${service.id}`" class="font-medium">
                {{ service.name }}
              </h4>
              <UiSwitch
                v-model="draft[service.id]"
                :aria-labelledby="`duxt-consent-${service.id}`"
                :aria-describedby="`duxt-consent-${service.id}-about`"
              />
            </div>
            <p
              :id="`duxt-consent-${service.id}-about`"
              class="mt-1 text-muted-foreground"
            >
              {{ text(service.description) }}
            </p>
            <dl class="mt-3 flex flex-col gap-2 text-xs text-muted-foreground">
              <div>
                <dt class="font-medium text-foreground">
                  {{ $t('duxt.consent.provider') }}
                </dt>
                <dd>{{ text(service.provider) }}</dd>
              </div>
              <div v-if="service.cookies.length">
                <dt class="font-medium text-foreground">
                  {{ $t('duxt.consent.cookies') }}
                </dt>
                <dd
                  v-for="cookie in service.cookies"
                  :key="`${cookie.name}:${cookie.type}:${cookie.lifetime}`"
                >
                  <code class="duxt-consent-name font-mono">{{
                    cookie.name
                  }}</code>
                  ({{ cookieNote(cookie) }})
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <div class="duxt-consent-answers grid gap-2">
          <UiButton
            variant="outline"
            @click="finish(() => answerAll(consent.services.value, true))"
          >
            {{ $t('duxt.consent.acceptAll') }}
          </UiButton>
          <UiButton
            variant="outline"
            @click="finish(() => answerAll(consent.services.value, false))"
          >
            {{ $t('duxt.consent.onlyNecessary') }}
          </UiButton>
          <UiButton variant="outline" @click="finish(() => save({ ...draft }))">
            {{ $t('duxt.consent.save') }}
          </UiButton>
        </div>

        <UiDialogClose as-child>
          <UiButton
            variant="ghost"
            size="icon-sm"
            class="absolute end-3 top-3"
            :aria-label="$t('duxt.consent.close')"
          >
            <Icon name="lucide:x" />
          </UiButton>
        </UiDialogClose>
      </UiDialogContent>
    </UiDialog>
  </ConfigProvider>
</template>

<!-- The utility classes above are ones duxt's own stylesheet has. A second set of
     utilities would override the theme's, so the rest is written out here. -->
<style>
.duxt-consent-banner {
  max-height: 75dvh;
}

.duxt-consent-body {
  padding-bottom: max(1rem, env(safe-area-inset-bottom));
}

.duxt-consent-dialog[role='dialog'] {
  max-height: calc(100dvh - 2rem);
}

.duxt-consent-name {
  word-break: break-all;
}

@media (width >= 40rem) {
  .duxt-consent-answers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .duxt-consent-dialog[role='dialog'] {
    max-width: 36rem;
  }
}

@media (width >= 64rem) {
  .duxt-consent-banner .duxt-consent-body {
    flex-direction: row;
    align-items: center;
    gap: 2rem;
  }
}
</style>
