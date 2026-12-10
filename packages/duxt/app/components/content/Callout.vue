<script setup lang="ts">
// MDC: `::callout{type="warning"}`. Quieter than a coloured panel — the colour
// sits on the icon and a thin left rule, the surface stays close to the page,
// and the title reads as text rather than as a warning label.
const props = withDefaults(
  defineProps<{
    type?: 'info' | 'tip' | 'warning' | 'danger';
    title?: string;
    icon?: string;
  }>(),
  { type: 'info' }
);

const variants = {
  info: { icon: 'lucide:info', rule: 'border-s-sky-500', text: 'text-sky-500' },
  tip: {
    icon: 'lucide:lightbulb',
    rule: 'border-s-emerald-500',
    text: 'text-emerald-500'
  },
  warning: {
    icon: 'lucide:triangle-alert',
    rule: 'border-s-amber-500',
    text: 'text-amber-500'
  },
  danger: {
    icon: 'lucide:octagon-alert',
    rule: 'border-s-red-500',
    text: 'text-red-500'
  }
};

const variant = computed(() => variants[props.type]);
</script>

<template>
  <!-- A note, not an alert: `role="alert"` is a live region, and a screen
       reader would announce every callout on the page as it loads. -->
  <UiAlert
    role="note"
    class="my-5 flex items-start gap-2.5 rounded-md border border-s-2 bg-muted/30 px-3 py-2.5"
    :class="variant.rule"
  >
    <Icon
      :name="icon ?? variant.icon"
      class="mt-[3px] size-4 shrink-0"
      :class="variant.text"
    />

    <div class="min-w-0 flex-1">
      <UiAlertTitle v-if="title" class="mb-0.5 font-medium text-foreground">
        {{ title }}
      </UiAlertTitle>
      <UiAlertDescription
        class="text-muted-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_a]:text-foreground [&_code]:text-foreground [&_p]:my-1.5"
      >
        <slot />
      </UiAlertDescription>
    </div>
  </UiAlert>
</template>
