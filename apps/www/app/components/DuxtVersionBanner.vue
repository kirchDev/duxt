<script setup lang="ts">
/**
 * The layer's version banner, with the demo's notice above it. Shadowed
 * because every page template draws this component in the same place, the
 * wiki's and the generated sections' included, and `duxt.announcements` cannot
 * be limited to a part of the site. Goes with the demo (#232).
 */
import LayerVersionBanner from '@duxt/components/DuxtVersionBanner.vue';

const path = useDuxtPath();
const { locale } = useI18n();

const ISSUE = 'https://github.com/kirchDev/duxt/issues/232';

const TEXTS = {
  en: {
    title: 'The demo pages are being rebuilt',
    text: 'They broke with release 0.15.0, so some things here do not work. Rebuilding them is on our to-do list:'
  },
  de: {
    title: 'Die Demo-Seiten werden neu gebaut',
    text: 'Sie sind mit Release 0.15.0 kaputtgegangen, deshalb funktioniert hier manches nicht. Der Neubau steht auf unserer To-do-Liste:'
  },
  es: {
    title: 'Las páginas de demostración se están rehaciendo',
    text: 'Se rompieron con la versión 0.15.0, así que algunas cosas no funcionan. Rehacerlas está en nuestra lista de tareas:'
  },
  fr: {
    title: 'Les pages de démonstration sont en cours de refonte',
    text: 'Elles ont cessé de fonctionner correctement avec la version 0.15.0. Leur refonte est sur notre liste de tâches :'
  },
  pt: {
    title: 'As páginas de demonstração estão a ser refeitas',
    text: 'Deixaram de funcionar bem com a versão 0.15.0. Refazê-las está na nossa lista de tarefas:'
  }
};

const isDemo = computed(
  () => path.value === '/demo' || path.value.startsWith('/demo/')
);
const notice = computed(
  () => TEXTS[locale.value.split('-')[0] as keyof typeof TEXTS] ?? TEXTS.en
);
</script>

<template>
  <UiAlert
    v-if="isDemo"
    role="status"
    data-demo-notice
    class="mb-6 flex items-start gap-2.5 rounded-md border border-s-2 border-s-amber-500 bg-muted/30 px-3 py-2.5"
  >
    <Icon
      name="lucide:construction"
      class="mt-[3px] size-4 shrink-0 text-amber-500"
    />

    <div class="min-w-0 flex-1">
      <UiAlertTitle class="mb-0.5 font-medium text-foreground">
        {{ notice.title }}
      </UiAlertTitle>

      <UiAlertDescription class="text-muted-foreground">
        {{ notice.text }}
        <NuxtLink
          :to="ISSUE"
          target="_blank"
          rel="noopener"
          class="font-medium text-foreground underline underline-offset-4"
          >#232</NuxtLink
        >
      </UiAlertDescription>
    </div>
  </UiAlert>

  <LayerVersionBanner />
</template>
