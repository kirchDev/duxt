<script setup lang="ts">
import { resolveDuxtText } from '@duxt/utils/duxt-text';

const props = defineProps<{
  labels: Record<
    | 'feature'
    | 'staticExport'
    | 'server'
    | 'output'
    | 'runtime'
    | 'request'
    | 'externalApi'
    | 'table'
    | 'diagram',
    DuxtText
  >;
}>();

const { locale } = useI18n();
function label(key: keyof typeof props.labels) {
  const value = resolveDuxtText(
    props.labels[key],
    locale.value,
    () => undefined
  );
  return typeof value === 'string' ? value : undefined;
}

const examples = [
  { value: 'table', icon: 'lucide:table-2' },
  { value: 'diagram', icon: 'lucide:workflow' }
] as const;
const active = ref('table');
const source = ref(false);
const { copied, copy } = useDuxtCopy();

const diagram = `---
config:
  flowchart:
    minNodeWidth: 48
    padding: 10
    nodeSpacing: 32
---
flowchart LR
  A(Markdown) --> B(duxt):::brand
  B --> C(HTML)
  B --> D(llms.txt)
  B --> E(.md)`;

// The same MDC syntax as the examples in the writing guide.
const markdown = computed(() =>
  active.value === 'diagram'
    ? ['```mermaid', diagram, '```'].join('\n')
    : `::comparison{highlight="${label('server')}"}
| ${label('feature')} | ${label('staticExport')} | ${label('server')} |
| --- | --- | --- |
| ${label('output')} | | |
| HTML | :yes | :yes |
| Markdown | :yes | :yes |
| ${label('runtime')} | | |
| ${label('request')} | :partly[${label('externalApi')}] | :yes |
| MCP | :no | :yes |
::`
);
</script>

<template>
  <UiTabs
    v-model="active"
    class="min-w-0 gap-0 rounded-lg border bg-card text-card-foreground shadow-sm [--duxt-surface:var(--card)]"
  >
    <DuxtCodeToolbar class="flex-wrap rounded-t-lg">
      <UiTabsList variant="bare" :aria-label="$t('duxt.page.tabs')">
        <UiTabsTrigger
          v-for="example in examples"
          :key="example.value"
          :value="example.value"
          variant="pill"
          class="max-[24rem]:px-1.5"
        >
          <Icon
            :name="example.icon"
            class="size-3.5 in-data-[state=active]:text-primary max-[24rem]:hidden"
            aria-hidden="true"
          />
          {{ label(example.value) }}
        </UiTabsTrigger>
      </UiTabsList>
      <UiButton
        variant="ghost"
        size="sm"
        class="ms-auto px-2 text-xs text-muted-foreground max-[24rem]:px-1"
        @click="source = !source"
      >
        <Icon
          :name="source ? 'lucide:eye' : 'lucide:code-xml'"
          class="size-4 max-[24rem]:hidden"
          aria-hidden="true"
        />
        {{ source ? $t('duxt.code.preview') : 'Markdown' }}
      </UiButton>
      <DuxtCopyButton v-if="source" :copied="copied" @click="copy(markdown)" />
    </DuxtCodeToolbar>

    <UiTabsContent
      v-for="example in examples"
      :key="example.value"
      :value="example.value"
      class="min-w-0 rounded-b-lg focus-visible:ring-2 focus-visible:ring-ring"
    >
      <DuxtCodeBlock
        v-if="source"
        :header="false"
        :code="markdown"
        language="markdown"
        class="my-0! rounded-t-none! border-0! [&_pre]:whitespace-pre-wrap! [&_pre]:wrap-anywhere [&_pre]:text-xs! sm:[&_pre]:text-sm!"
      />
      <div
        v-else-if="example.value === 'diagram'"
        class="diagram grid min-h-78 items-center rounded-b-lg bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[1rem_1rem]"
      >
        <Mermaid
          :code="diagram"
          class="my-0! rounded-none! border-0! [&_button]:focus-visible:ring-inset [&_svg]:max-w-[24rem]! [&_button]:py-10 sm:[&_button]:py-5"
        />
      </div>
      <div
        v-else
        class="comparison typeset mx-auto max-w-lg p-3 text-sm sm:px-6 sm:py-4 max-sm:[&_thead_th]:text-xs"
      >
        <Comparison :highlight="label('server')">
          <!-- Comparison redraws the cells from their child VNodes. -->
          <table>
            <thead>
              <tr>
                <th><span>{{ label('feature') }}</span></th>
                <th><span>{{ label('staticExport') }}</span></th>
                <th><span>{{ label('server') }}</span></th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><span>{{ label('output') }}</span></td>
                <td></td>
                <td></td>
              </tr>
              <tr>
                <td><span>HTML</span></td>
                <td><Yes /></td>
                <td><Yes /></td>
              </tr>
              <tr>
                <td><span>Markdown</span></td>
                <td><Yes /></td>
                <td><Yes /></td>
              </tr>
              <tr>
                <td><span>{{ label('runtime') }}</span></td>
                <td></td>
                <td></td>
              </tr>
              <tr>
                <td><span>{{ label('request') }}</span></td>
                <td><Partly>{{ label('externalApi') }}</Partly></td>
                <td><Yes /></td>
              </tr>
              <tr>
                <td><span>MCP</span></td>
                <td><No /></td>
                <td><Yes /></td>
              </tr>
            </tbody>
          </table>
        </Comparison>
      </div>
    </UiTabsContent>
  </UiTabs>
</template>

<style scoped>
/* The short preview fits all three columns. Keep the product accent in
   the header and the outline on the mark that opens an explanation. */
.comparison :deep([data-duxt-comparison-group]) {
  margin-top: 0;
}
.comparison :deep([data-duxt-comparison-bar]) {
  position: static;
  padding-top: 0;
}
.comparison :deep(table) {
  --duxt-comparison-feature: 36%;
  min-width: 0;
}
.comparison :deep(:is(tr, th, td)) {
  background: transparent;
  border-inline: 0;
}
.comparison :deep(:is(th, td)) {
  padding-inline: 0.25rem;
  overflow-wrap: anywhere;
}
.comparison :deep(th[scope='rowgroup']) {
  padding-block: 0.875rem 0.125rem;
  font-weight: 500;
}
.comparison :deep(tr:has(th[scope='rowgroup']) > *) {
  border-top: 0;
}
.comparison :deep(tr:has(th[scope='row']) > *) {
  height: 2.5rem;
  padding-block: 0.375rem;
}
.comparison :deep([data-duxt-answer] > :is([aria-hidden], button)) {
  color: var(--foreground);
  background: transparent;
  border-radius: 0.375rem;
  outline-offset: 0;
}
.comparison :deep([data-duxt-answer='no'] > [aria-hidden]) {
  color: var(--muted-foreground);
}

.diagram :deep(.node rect) {
  fill: var(--background) !important;
  stroke: var(--border) !important;
  filter: none !important;
}
.diagram :deep(.brand rect) {
  fill: color-mix(in oklab, var(--primary) 16%, var(--card)) !important;
  stroke: var(--primary) !important;
}
.diagram :deep(.nodeLabel) {
  color: var(--foreground) !important;
}
</style>

<style>
/* Keep Mermaid's layout measurements synchronous with reduced motion enabled. */
[id^='dduxt-mermaid-'] * {
  transition-property: none;
}
</style>
