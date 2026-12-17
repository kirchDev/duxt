<script setup lang="ts">
import { TabsContent, TabsRoot } from 'reka-ui';

const props = defineProps<{
  heading: { title: string; description?: string };
  bands: { showcase: DuxtResolved<DuxtShowcase>; index: number }[];
}>();

const headingId = useId();
const selected = ref(props.bands[0]!.index);

// The form and its live samples need one mounted client. When the samples
// have prose, the client renders the two tab panels around its own rows.
const entries = computed(() =>
  props.bands.map(({ showcase, index }) => {
    const samples =
      duxtShowcaseRows(showcase) === 2 && showcase.demo.type === 'operation'
        ? showcase.demo.samples
        : undefined;
    const labels = [showcase.badge || showcase.title];
    if (samples) labels.push(samples.badge || samples.title);
    const active =
      selected.value >= index && selected.value < index + labels.length;
    return { showcase, index, labels, active, split: Boolean(samples) };
  })
);
</script>

<template>
  <TabsRoot
    v-model="selected"
    as="section"
    :aria-labelledby="headingId"
    class="pt-12 sm:pt-16"
  >
    <div class="px-4 text-center">
      <h2
        :id="headingId"
        class="text-2xl font-semibold tracking-tight text-balance sm:text-3xl"
      >
        {{ heading.title }}
      </h2>
      <p
        v-if="heading.description"
        class="mx-auto mt-4 max-w-2xl text-base text-muted-foreground text-pretty"
      >
        {{ heading.description }}
      </p>
      <UiTabsList
        loop
        variant="bare"
        :aria-labelledby="headingId"
        class="mx-auto mt-6 w-fit max-w-full flex-wrap justify-center rounded-xl border bg-card p-1"
      >
        <template v-for="entry in entries" :key="entry.index">
          <UiTabsTrigger
            v-for="(label, offset) in entry.labels"
            :key="offset"
            :value="entry.index + offset"
            variant="pill"
            size="lg"
            class="max-w-full justify-center whitespace-normal [overflow-wrap:anywhere] data-[state=active]:bg-muted"
          >
            {{ label }}
          </UiTabsTrigger>
        </template>
      </UiTabsList>
    </div>

    <!-- All panels size the same grid cell. Visibility keeps inactive
         controls out of the focus order without losing edits or height. -->
    <div class="grid grid-cols-1 items-start">
      <component
        :is="split ? 'div' : TabsContent"
        v-for="{ showcase, index, split, active } in entries"
        :key="index"
        v-bind="split ? {} : { value: index, forceMount: true }"
        class="col-start-1 row-start-1 min-w-0"
        :inert="!active"
        :class="{ invisible: !active }"
      >
        <DuxtLandingShowcase
          :showcase="showcase"
          :index="index"
          :split-tabs="split ? index : undefined"
        >
          <template v-if="$slots.operation" #operation="operation">
            <slot name="operation" v-bind="operation" />
          </template>
        </DuxtLandingShowcase>
      </component>
    </div>
  </TabsRoot>
</template>
