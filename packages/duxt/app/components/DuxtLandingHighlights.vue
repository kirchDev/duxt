<script setup lang="ts">
const props = defineProps<{
  title?: string;
  items?: readonly DuxtResolved<DuxtFeature>[];
  groups?: readonly DuxtResolved<DuxtHighlightGroup>[];
  headingId?: string;
}>();
const localeLink = useDuxtLink();
const generatedId = useId();
const id = computed(() => props.headingId ?? generatedId);
</script>

<template>
  <section
    v-if="items?.length || groups?.length"
    :aria-labelledby="title ? id : undefined"
  >
    <div class="mx-auto w-full max-w-(--duxt-container-width) px-4 lg:px-8">
      <h2
        v-if="title"
        :id="id"
        class="text-center text-2xl font-semibold tracking-tight text-balance"
      >
        <DuxtBidi :text="title" />
      </h2>

      <div
        v-if="groups?.length"
        class="grid gap-x-8 gap-y-10 md:grid-cols-3"
        :class="{ 'mt-10': title }"
      >
        <div v-for="group in groups" :key="group.title">
          <component
            :is="title ? 'h3' : 'h2'"
            class="mb-6 text-base font-semibold tracking-tight"
          >
            <DuxtBidi :text="group.title" />
          </component>
          <ul class="grid gap-x-8 gap-y-6 sm:grid-cols-2 md:grid-cols-1">
            <li
              v-for="item in group.items"
              :key="item.title"
              class="flex items-start gap-3"
            >
              <Icon
                :name="item.icon ?? 'lucide:check'"
                class="mt-0.5 size-4.5 shrink-0 text-primary"
              />
              <div>
                <NuxtLink
                  :to="localeLink(item.to)"
                  :target="item.external ? '_blank' : undefined"
                  :rel="item.external ? 'noopener' : undefined"
                  class="text-sm font-medium underline-offset-4 hover:underline"
                >
                  <DuxtBidi :text="item.title" />
                </NuxtLink>
                <p
                  v-if="item.description"
                  class="mt-1 text-sm text-muted-foreground text-pretty"
                >
                  <DuxtBidi :text="item.description" />
                </p>
              </div>
            </li>
          </ul>
        </div>
      </div>

      <ul
        v-if="items?.length"
        class="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3"
        :class="{
          'mt-10': title || groups?.length
        }"
      >
        <li
          v-for="item in items"
          :key="item.title"
          class="flex items-start gap-3"
        >
          <Icon
            :name="item.icon ?? 'lucide:check'"
            class="mt-0.5 size-4.5 shrink-0 text-primary"
          />
          <div>
            <p class="text-sm font-medium"><DuxtBidi :text="item.title" /></p>
            <p
              v-if="item.description"
              class="mt-1 text-sm text-muted-foreground text-pretty"
            >
              <DuxtBidi :text="item.description" />
            </p>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
