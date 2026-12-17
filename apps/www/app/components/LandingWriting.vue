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
    rankSpacing: 28
    minNodeWidth: 40
    padding: 8
---
flowchart LR
  A[Markdown] --> B[duxt] --> C["HTML<br/>llms.txt<br/>.md"]`;
</script>

<template>
  <div
    class="grid min-w-0 rounded-xl border bg-card text-card-foreground shadow-sm [--duxt-surface:var(--card)]"
  >
    <figure class="min-w-0 rounded-t-xl bg-muted/30">
      <Mermaid
        :code="diagram"
        class="my-0! rounded-none! border-0! [&_button]:pt-8 [&_button]:focus-visible:ring-inset [&_svg]:max-w-[25rem]!"
      />
      <figcaption
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-y px-4 py-3 text-sm"
      >
        <NuxtLink
          external
          to="https://demo.duxt.page/docs/v2.x/versions"
          class="inline-flex items-center gap-1 font-medium underline decoration-border underline-offset-4 hover:decoration-current"
        >
          {{ label('versionsPage') }}
          <Icon
            name="lucide:arrow-up-right"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
        </NuxtLink>
        <Since version="v2.1.0" :inline="false" />
      </figcaption>
    </figure>
    <div
      class="typeset min-w-0 [&_[data-duxt-comparison-bar]]:pt-0 [&_[data-duxt-comparison-group]]:mt-0 [&_[role=group]]:rounded-b-xl [&_table]:min-w-0 [&_table]:[--duxt-comparison-feature:40%] [&_td]:px-2 [&_th]:px-2 [&_th]:wrap-anywhere [&_td]:wrap-anywhere sm:[&_td]:px-3 sm:[&_th]:px-3"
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
  </div>
</template>

<style>
/* Keep Mermaid's layout measurements synchronous with reduced motion enabled. */
[id^='dduxt-mermaid-'] * {
  transition-property: none;
}
</style>
