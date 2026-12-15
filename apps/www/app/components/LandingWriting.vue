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
const localeLink = useDuxtLink();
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
  <div class="grid items-start gap-6 lg:grid-cols-2">
    <div
      class="typeset min-w-0 rounded-xl border bg-card px-4 pb-4 sm:px-5 sm:pb-5 [&_[data-duxt-comparison-group]]:mt-0"
    >
      <Comparison>
        <table>
          <thead>
            <tr>
              <th>{{ label('feature') }}</th>
              <th>{{ label('staticExport') }}</th>
              <th>{{ label('server') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{{ label('output') }}</td>
              <td></td>
              <td></td>
            </tr>
            <tr>
              <td>HTML</td>
              <td><Yes /></td>
              <td><Yes /></td>
            </tr>
            <tr>
              <td>Markdown</td>
              <td><Yes /></td>
              <td><Yes /></td>
            </tr>
            <tr>
              <td>{{ label('runtime') }}</td>
              <td></td>
              <td></td>
            </tr>
            <tr>
              <td>{{ label('request') }}</td>
              <td><Partly>{{ label('externalApi') }}</Partly></td>
              <td><Yes /></td>
            </tr>
            <tr>
              <td>MCP</td>
              <td><No /></td>
              <td><Yes /></td>
            </tr>
          </tbody>
        </table>
      </Comparison>
    </div>

    <div class="min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <LazyMermaid :code="diagram" hydrate-on-visible />
      <p class="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <NuxtLink
          :to="localeLink('/demo/v2.x/versions')"
          class="underline decoration-border underline-offset-4 hover:decoration-current"
        >
          {{ label('versionsPage') }}
        </NuxtLink>
        <Since version="v2.1.0" :inline="false" />
      </p>
    </div>
  </div>
</template>
