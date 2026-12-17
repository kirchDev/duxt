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
    | 'versionsPage',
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

const diagram = `---
config:
  flowchart:
    nodeSpacing: 12
    minNodeWidth: 40
    padding: 8
---
flowchart TB
  A[Markdown] --> B[duxt]
  B --> C[HTML]
  B --> D["llms.txt"]
  B --> E[".md"]`;
</script>

<template>
  <div
    class="grid min-w-0 items-center gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
  >
    <div
      class="typeset min-w-0 [&_[data-duxt-comparison-group]]:mt-0 [&_table]:min-w-0 [&_table]:[--duxt-comparison-feature:40%] [&_td]:px-1.5 [&_th]:px-1.5 [&_th]:wrap-anywhere [&_td]:wrap-anywhere"
    >
      <Comparison>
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

    <div class="min-w-0">
      <Mermaid :code="diagram" class="my-0!" />
      <div class="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <NuxtLink
          external
          to="https://demo.duxt.page/docs/v2.x/versions"
          class="underline decoration-border underline-offset-4 hover:decoration-current"
        >
          {{ label('versionsPage') }}
        </NuxtLink>
        <Since version="v2.1.0" :inline="false" />
      </div>
    </div>
  </div>
</template>

<style>
/* Keep Mermaid's layout measurements synchronous with reduced motion enabled. */
[id^='dduxt-mermaid-'] * {
  transition-property: none;
}
</style>
