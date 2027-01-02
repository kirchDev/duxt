<script setup lang="ts">
defineProps<{ label: string; icon: string }>();
const id = useId();
const open = ref(false);
const section = useTemplateRef<HTMLElement>('section');

async function toggle() {
  open.value = !open.value;
  if (!open.value) return;
  await nextTick();
  const group = section.value;
  if (!group) return;
  // An option opened just above the fixed footer can otherwise expand
  // entirely out of sight. With reduced motion the list is already open.
  await Promise.allSettled(
    group
      .getAnimations({ subtree: true })
      .map((animation) => animation.finished)
  );
  if (open.value && group.isConnected)
    group.scrollIntoView({ block: 'nearest' });
}
</script>

<template>
  <div ref="section" class="border-b">
    <button
      type="button"
      :aria-expanded="open"
      :aria-controls="id"
      class="flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-start text-[13px] font-medium hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      @click="toggle"
    >
      <Icon :name="icon" class="size-4 text-muted-foreground" />
      {{ label }}
      <Icon
        name="lucide:chevron-down"
        class="ms-auto size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200"
        :class="open && 'rotate-180'"
      />
    </button>
    <div
      :id="id"
      :inert="!open"
      :aria-hidden="!open"
      class="grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-out"
      :class="
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      "
    >
      <div class="min-h-0 overflow-clip">
        <slot />
      </div>
    </div>
  </div>
</template>
