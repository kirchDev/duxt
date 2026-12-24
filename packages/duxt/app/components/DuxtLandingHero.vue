<script setup lang="ts">
const props = defineProps<{
  headline: string;
  description?: string;
  badge?: string | DuxtResolved<DuxtBadge>;
  actions?: readonly DuxtResolved<DuxtAction>[];
  fallbackTo?: string;
  command?: string | DuxtResolved<DuxtLandingCommand>;
  stats?: readonly DuxtResolved<DuxtStat>[];
}>();
const localeLink = useDuxtLink();
const badge = computed(() =>
  typeof props.badge === 'string'
    ? props.badge
      ? { label: props.badge }
      : undefined
    : props.badge
);
</script>

<template>
  <section
    class="relative isolate overflow-hidden lg:grid lg:min-h-[calc(66svh-3.5rem-1px-var(--duxt-announcement-height)-var(--duxt-landing-gap))] lg:items-end lg:[--duxt-hero-gap:clamp(1.25rem,calc(5svh-1.6rem),2.5rem)]"
  >
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10">
      <div
        class="absolute inset-0 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:3rem_3rem] opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]"
      />
      <div
        class="absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
      />
      <div
        class="absolute top-20 -right-32 size-[28rem] rounded-full bg-primary/10 blur-3xl"
      />
      <!-- The bottom edge. Without it the grid stops on a hard line across
         the page, which reads as a section border nobody drew. -->
      <div
        class="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-background"
      />
    </div>

    <div class="mx-auto max-w-5xl px-4 pt-8 text-center sm:pt-14">
      <UiBadge
        v-if="badge"
        :variant="badge.variant ?? 'secondary'"
        class="mb-4 lg:mb-(--duxt-hero-gap)"
        :as-child="Boolean(badge.to)"
      >
        <NuxtLink
          v-if="badge.to"
          :to="localeLink(badge.to)"
          :target="badge.external ? '_blank' : undefined"
          :rel="badge.external ? 'noopener' : undefined"
        >
          <Icon v-if="badge.icon" :name="badge.icon" class="size-3" />
          <DuxtBidi :text="badge.label" />
        </NuxtLink>

        <template v-else>
          <Icon v-if="badge.icon" :name="badge.icon" class="size-3" />
          <DuxtBidi :text="badge.label" />
        </template>
      </UiBadge>

      <h1
        class="text-4xl font-semibold tracking-tight text-balance sm:text-6xl lg:text-[clamp(3.75rem,6svh,4.5rem)]"
      >
        <DuxtBidi :text="headline" />
      </h1>

      <p
        v-if="description"
        class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground text-pretty sm:text-xl lg:mt-(--duxt-hero-gap)"
      >
        <DuxtBidi :text="description" />
      </p>

      <slot name="actions">
        <DuxtLandingActions
          v-if="actions?.length"
          :actions="actions"
          :fallback-to="fallbackTo"
        />
      </slot>
      <slot name="command">
        <DuxtLandingCommand
          v-if="command"
          :command="command"
          class="mt-5 lg:mt-(--duxt-hero-gap)"
        />
      </slot>
      <slot name="stats">
        <DuxtLandingStats v-if="stats?.length" :stats="stats" />
      </slot>
      <slot />
    </div>
  </section>
</template>
