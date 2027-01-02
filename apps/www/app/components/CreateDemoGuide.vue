<script setup lang="ts">
import { createMessages } from '../create/messages';

const localeLink = useDuxtLink();
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
</script>

<template>
  <UiCard
    class="gap-[calc(1rem*var(--duxt-density,1))] p-[calc(1.25rem*var(--duxt-density,1))]"
  >
    <div
      class="drawing -mx-2 -mt-2 grid place-items-center rounded-lg"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 136"
        class="h-36 w-full text-primary"
        fill="none"
        stroke="currentColor"
        stroke-linejoin="round"
      >
        <g stroke-width="1.5">
          <path
            v-for="y in [36, 18, 0]"
            :key="y"
            :transform="`translate(0 ${y})`"
            d="M56 49 Q50 52 56 55 L114 85 Q120 88 126 85 L184 55 Q190 52 184 49 L126 19 Q120 16 114 19Z"
            class="fill-card"
          />
          <path
            d="M56 49 Q50 52 56 55 L114 85 Q120 88 126 85 L184 55 Q190 52 184 49 L126 19 Q120 16 114 19Z"
            class="fill-primary"
          />
          <path
            d="m109 44-19 4 7 11m31-21-16 28m19-6 19-4-7-11"
            stroke-width="4"
            stroke-linecap="round"
            class="stroke-primary-foreground"
          />
        </g>
        <path
          d="M46 69 4 48m190 20 42-21M46 87 4 108m190-21 42 21"
          stroke-dasharray="3 4"
          opacity=".45"
        />
      </svg>
    </div>
    <h2 class="text-xl font-semibold tracking-tight">{{ text.start }}</h2>
    <p class="-mt-2 text-sm text-muted-foreground">{{ text.guide }}</p>
    <UiButton as-child>
      <a
        :href="localeLink('/getting-started/installation')"
        target="_blank"
        rel="noopener"
      >
        {{ $t('duxt.nav.docs') }}
        <Icon name="lucide:arrow-up-right" />
      </a>
    </UiButton>
  </UiCard>
</template>

<style scoped>
.drawing {
  background-color: color-mix(in oklab, var(--primary) 5%, var(--background));
  background-image: radial-gradient(
    color-mix(in oklab, var(--primary) 18%, transparent) 1px,
    transparent 1px
  );
  background-size: 13px 13px;
  background-position: center;
}
</style>
