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

const diagram = `flowchart LR
  A[Markdown] --> B[duxt]
  B --> C[HTML]
  B --> D["llms.txt"]
  B --> E[".md"]`;
</script>

<template>
  <div
    class="grid min-w-0 gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-2 lg:items-center lg:gap-8"
  >
    <div
      class="typeset min-w-0 [--duxt-surface:var(--card)] [&_[data-duxt-comparison-group]]:mt-0 [&_table]:[--duxt-comparison-feature:8rem]"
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
