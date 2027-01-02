<script setup lang="ts">
defineProps<{ feature: DuxtResolved<DuxtFeature>; illustrated?: boolean }>();
const localeLink = useDuxtLink();
const linkComponent = resolveComponent('NuxtLink');
</script>

<template>
  <component
    v-if="illustrated"
    :is="feature.to ? linkComponent : 'div'"
    :to="feature.to ? localeLink(feature.to) : undefined"
    :target="feature.external ? '_blank' : undefined"
    :rel="feature.external ? 'noopener' : undefined"
    class="group row-span-3 grid grid-rows-subgrid rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
  >
    <UiCard
      class="row-span-3 grid grid-rows-subgrid gap-2 pt-0 transition-colors group-hover:border-primary/50"
    >
      <slot name="art" />
      <UiCardTitle
        class="flex items-start gap-3 px-(--duxt-card-padding) text-lg leading-snug tracking-tight group-hover:text-primary group-focus-visible:text-primary motion-safe:transition-colors"
      >
        <Icon
          v-if="feature.icon"
          :name="feature.icon"
          class="mt-0.5 size-5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <!-- Reserve the arrow's width so it can follow the last word
             without wrapping onto a line of its own. -->
        <span class="pe-5">
          <DuxtBidi :text="feature.title" /><Icon
            v-if="feature.to"
            name="lucide:arrow-right"
            class="-me-5 ms-1 inline-block size-4 align-[-0.125em] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-opacity rtl:-scale-x-100"
            aria-hidden="true"
          />
        </span>
      </UiCardTitle>
      <UiCardDescription
        class="min-h-[3lh] px-(--duxt-card-padding) text-pretty leading-relaxed max-[28rem]:min-h-[4lh]"
      >
        <DuxtBidi :text="feature.description" />
      </UiCardDescription>
    </UiCard>
  </component>
  <component
    v-else
    :is="feature.to ? linkComponent : 'div'"
    :to="feature.to ? localeLink(feature.to) : undefined"
    :target="feature.external ? '_blank' : undefined"
    :rel="feature.external ? 'noopener' : undefined"
    class="group"
  >
    <UiCard
      class="h-full transition-colors"
      :class="
        feature.to
          ? 'group-hover:border-foreground/20 group-hover:bg-muted/30'
          : ''
      "
    >
      <slot name="art" />
      <UiCardHeader>
        <span
          v-if="feature.icon"
          class="mb-1 flex size-9 items-center justify-center rounded-lg border bg-muted/50"
        >
          <Icon :name="feature.icon" class="size-4.5 text-primary" />
        </span>

        <UiCardTitle class="flex items-center gap-1.5 text-base">
          <DuxtBidi :text="feature.title" />
          <Icon
            v-if="feature.to"
            :name="
              feature.external ? 'lucide:arrow-up-right' : 'lucide:arrow-right'
            "
            class="size-3.5 text-muted-foreground rtl:-scale-x-100 transition-transform ltr:group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
          />
        </UiCardTitle>

        <UiCardDescription class="text-pretty">
          <DuxtBidi :text="feature.description" />
        </UiCardDescription>
      </UiCardHeader>
    </UiCard>
  </component>
</template>
