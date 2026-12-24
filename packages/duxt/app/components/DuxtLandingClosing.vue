<script setup lang="ts">
const props = defineProps<{
  title: string;
  action?: DuxtResolved<DuxtAction>;
  fallbackTo?: string;
  command?: string | DuxtResolved<DuxtLandingCommand>;
  headingId?: string;
}>();
const actionLink = useDuxtActionLink();
const generatedId = useId();
const id = computed(() => props.headingId ?? generatedId);
</script>

<template>
  <section
    data-duxt-landing-closing
    class="bg-radial-[ellipse_at_bottom] from-primary/10 to-transparent to-70% px-4 pb-(--duxt-landing-gap) text-center lg:px-8"
    :aria-labelledby="id"
  >
    <h2
      :id="id"
      class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl"
    >
      <DuxtBidi :text="title" />
    </h2>
    <DuxtLandingCommand v-if="command" :command="command" class="mt-5" />
    <slot name="action">
      <UiButton
        v-if="action"
        as-child
        size="lg"
        :variant="action.variant ?? 'default'"
        class="mt-6"
      >
        <NuxtLink
          :to="actionLink(action, fallbackTo)"
          :target="action.external ? '_blank' : undefined"
          :rel="action.external ? 'noopener' : undefined"
        >
          <Icon
            v-if="action.icon"
            :name="action.icon"
            class="size-4"
            :class="mirroredIcon(action.icon)"
          />
          <DuxtBidi :text="action.label" />
        </NuxtLink>
      </UiButton>
    </slot>
    <slot />
  </section>
</template>
