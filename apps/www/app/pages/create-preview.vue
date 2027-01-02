<script setup lang="ts">
import { DEMO_CONFIG, DEMO_INSTALL } from '../create/demo';
import { createMessages } from '../create/messages';

definePageMeta({ layout: false });
const { locale } = useI18n();
const text = computed(() => createMessages(locale.value));
useSeoMeta({ title: () => text.value.preview, robots: 'noindex, follow' });

const localeLink = useDuxtLink();
const { data: navigation } = await useDuxtNavigation();
// The chart, search results and accordions use the same localised pages as the
// documentation sidebar. Following a link leaves the editor open in its tab.
const sections = computed(() =>
  (navigation.value ?? [])
    .filter((section) => section.children?.length)
    .map((section) => ({
      title: section.title,
      path: section.path,
      icon:
        typeof section.icon === 'string' ? section.icon : 'lucide:book-open',
      pages: flattenedNavigationPages(section.children!)
    }))
    .filter((section) => section.pages.length)
);
const pages = computed(() =>
  sections.value.flatMap((section) => section.pages)
);
const maxPages = computed(() =>
  Math.max(...sections.value.map((section) => section.pages.length))
);
const selected = ref(
  Math.max(
    0,
    sections.value.findIndex(({ path }) => path === '/customization')
  )
);
const section = computed(() => sections.value[selected.value]);
const query = ref('');
const results = computed(() =>
  pages.value.filter((page) =>
    page.title.toLowerCase().includes(query.value.trim().toLowerCase())
  )
);
const project = [
  { name: 'app/', children: [{ name: 'app.config.ts' }] },
  {
    name: 'docs/',
    children: [
      {
        name: '1.getting-started/',
        children: [{ name: '1.installation.md' }, { name: '2.first-run.md' }]
      },
      { name: 'index.md' }
    ]
  },
  { name: 'nuxt.config.ts' },
  { name: 'package.json' }
];
</script>

<template>
  <main
    id="duxt-main"
    data-create-demo
    class="grid min-h-dvh content-start items-start gap-4 bg-muted/25 p-4 sm:grid-cols-2 min-[58rem]:grid-cols-3 lg:gap-5 lg:p-6 min-[86rem]:grid-cols-4 min-[86rem]:gap-7 min-[86rem]:p-8 dark:bg-background"
  >
    <div class="grid min-w-0 grid-cols-1 gap-[inherit] max-sm:contents">
      <UiCard
        v-if="section"
        class="gap-[calc(1rem*var(--duxt-density,1))] p-[calc(1.25rem*var(--duxt-density,1))]"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h1 class="font-semibold tracking-tight">
            {{ $t('duxt.nav.docs') }}
          </h1>
          <DuxtVersion />
        </div>
        <div class="flex items-baseline gap-2">
          <span class="text-4xl font-semibold tracking-tight tabular-nums">{{
            pages.length
          }}</span>
          <span class="text-sm text-muted-foreground">{{
            $t('duxt.nav.pages')
          }}</span>
          <UiBadge variant="secondary" class="ms-auto"
            >{{ sections.length }} {{ $t('duxt.nav.sections') }}</UiBadge
          >
        </div>
        <div
          role="group"
          :aria-label="$t('duxt.nav.sections')"
          class="flex h-32 items-end border-b"
        >
          <button
            v-for="(item, i) of sections"
            :key="item.path"
            :title="`${item.title} · ${item.pages.length}`"
            :aria-label="`${item.title} · ${item.pages.length}`"
            :aria-pressed="selected === i"
            class="group flex h-full min-w-0 flex-1 cursor-pointer items-end rounded-t-sm px-[1%] focus-visible:outline-2"
            @click="selected = i"
          >
            <span
              class="w-full rounded-t-sm bg-primary/50 transition-colors group-hover:bg-primary/80 group-aria-pressed:bg-primary"
              :style="{ height: `${(100 * item.pages.length) / maxPages}%` }"
            />
          </button>
        </div>
        <a
          :href="localeLink(section.pages[0]!.path)"
          target="_blank"
          rel="noopener"
          class="flex items-center gap-2 rounded-md text-sm font-medium hover:underline"
        >
          <Icon :name="section.icon" class="size-4 shrink-0 text-primary" />
          <span aria-live="polite"
            >{{ section.title }} · {{ section.pages.length }}</span
          >
          <Icon
            name="lucide:arrow-up-right"
            class="ms-auto size-4 shrink-0 text-muted-foreground"
          />
        </a>
      </UiCard>
      <UiButton as-child variant="outline" class="justify-between">
        <a href="#mdc">
          <Icon name="lucide:blocks" />
          {{ text.components }} · {{ text.gallery }} · MDC
          <Icon name="lucide:arrow-down" class="ms-auto" />
        </a>
      </UiButton>
      <FileTree
        title="my-docs/"
        :tree="project"
        class="my-0! max-sm:order-last"
      />
    </div>

    <div class="grid min-w-0 grid-cols-1 gap-[inherit]">
      <CreateDemoPage />
      <DuxtCodeBlock
        language="ts"
        filename="nuxt.config.ts"
        :code="DEMO_CONFIG"
        class="my-0!"
      >
        <pre
          class="language-ts duxt-code-body overflow-x-auto p-4 text-[13px] leading-6"
        ><code>{{ DEMO_CONFIG }}</code></pre>
      </DuxtCodeBlock>
      <PackageManagers
        :command="DEMO_INSTALL"
        :managers="['pnpm', 'npm', 'bun']"
        class="my-0!"
      />
    </div>

    <div class="grid min-w-0 grid-cols-1 gap-[inherit]">
      <CreateDemoGuide />
      <UiCard
        class="gap-[calc(0.75rem*var(--duxt-density,1))] p-[calc(0.75rem*var(--duxt-density,1))]"
      >
        <label class="relative">
          <Icon
            name="lucide:search"
            class="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <UiInput
            v-model="query"
            type="search"
            class="bg-background/50 ps-9"
            :aria-label="$t('duxt.search.label')"
            :placeholder="$t('duxt.search.placeholder')"
          />
        </label>
        <div
          class="flex items-center justify-between px-2 text-xs font-medium text-muted-foreground"
        >
          {{ $t('duxt.nav.pages') }}
          <span role="status" class="tabular-nums">{{ results.length }}</span>
        </div>
        <ul v-if="results.length" class="max-h-60 overflow-y-auto">
          <li v-for="item of results" :key="item.path">
            <a
              :href="localeLink(item.path)"
              target="_blank"
              rel="noopener"
              class="group flex items-center gap-2.5 rounded-md px-2 py-2.5 text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            >
              <Icon
                :name="
                  typeof item.icon === 'string' ? item.icon : 'lucide:file-text'
                "
                class="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
              />
              {{ item.title }}
              <Icon
                name="lucide:arrow-up-right"
                class="ms-auto size-3.5 shrink-0 text-muted-foreground"
              />
            </a>
          </li>
        </ul>
        <p v-else class="px-2 pb-2 text-sm wrap-anywhere">
          {{ $t('duxt.search.empty', { query }) }}
        </p>
      </UiCard>
    </div>

    <div
      class="grid min-w-0 grid-cols-1 items-start gap-[inherit] min-[58rem]:max-[86rem]:col-span-3 min-[58rem]:max-[86rem]:grid-cols-3"
    >
      <UiCard
        v-if="section"
        class="gap-[calc(1rem*var(--duxt-density,1))] p-[calc(1.25rem*var(--duxt-density,1))]"
      >
        <div class="flex items-center gap-2">
          <Icon :name="section.icon" class="size-4 shrink-0 text-primary" />
          <h2 class="font-semibold tracking-tight">{{ section.title }}</h2>
        </div>
        <Accordion :key="section.path" class="my-0!">
          <AccordionItem
            v-for="item of section.pages"
            :key="item.path"
            :label="item.title"
          >
            <p class="mb-2 text-muted-foreground">{{ item.description }}</p>
            <a
              :href="localeLink(item.path)"
              target="_blank"
              rel="noopener"
              class="inline-flex items-center gap-1 text-primary hover:underline"
            >
              {{ $t('duxt.nav.docs') }}
              <Icon name="lucide:arrow-up-right" class="size-4" />
            </a>
          </AccordionItem>
        </Accordion>
      </UiCard>
      <Callout :title="text.tip" type="tip" class="my-0!">{{
        text.tipBody
      }}</Callout>
      <DuxtPageFeedback v-slot="{ answered, answer }">
        <UiCard
          class="gap-[calc(0.75rem*var(--duxt-density,1))] p-[calc(1.25rem*var(--duxt-density,1))] text-sm"
        >
          <h2 class="font-medium">{{ $t('duxt.page.helpful.question') }}</h2>
          <div v-if="answered === undefined" class="flex flex-wrap gap-2">
            <UiButton size="sm" variant="outline" @click="answer(true)">
              <Icon name="lucide:thumbs-up" />
              {{ $t('duxt.page.helpful.yes') }}
            </UiButton>
            <UiButton size="sm" variant="outline" @click="answer(false)">
              <Icon name="lucide:thumbs-down" />
              {{ $t('duxt.page.helpful.no') }}
            </UiButton>
          </div>
          <span v-else role="status" class="text-muted-foreground">
            {{ $t('duxt.page.helpful.thanks') }}
          </span>
        </UiCard>
      </DuxtPageFeedback>
    </div>
    <CreateExamples />
  </main>
  <UiToaster position="bottom-right" />
</template>
