<script setup lang="ts">
defineProps<{
  features: readonly DuxtResolved<DuxtFeature>[];
  title: string;
  headingId: string;
}>();

const localeLink = useDuxtLink();
const { locale } = useI18n();

const intros: Record<string, { badge: string; description: string }> = {
  en: {
    badge: 'Features',
    description:
      'Write in Markdown. Let duxt handle navigation, version switching and build checks.'
  },
  de: {
    badge: 'Funktionen',
    description:
      'Schreib in Markdown. duxt übernimmt Navigation, Versionswechsel und Build-Prüfungen.'
  },
  es: {
    badge: 'Funciones',
    description:
      'Escribe en Markdown. duxt se encarga de la navegación, el cambio de versión y las comprobaciones de compilación.'
  },
  fr: {
    badge: 'Fonctionnalités',
    description:
      'Écrivez en Markdown. duxt gère la navigation, le changement de version et les vérifications à la compilation.'
  },
  pt: {
    badge: 'Funcionalidades',
    description:
      'Escreve em Markdown. O duxt trata da navegação, da troca de versões e das verificações de compilação.'
  },
  'pt-BR': {
    badge: 'Funcionalidades',
    description:
      'Escreva em Markdown. O duxt cuida da navegação, da troca de versões e das verificações de compilação.'
  }
};
const intro = computed(() => {
  const [language] = locale.value.split('-');
  return intros[locale.value] ?? intros[language!] ?? intros.en;
});
</script>

<template>
  <DuxtLandingProse
    :heading-id="headingId"
    :prose="{ ...intro, title, icon: 'lucide:blocks' }"
    class="mb-8 max-w-3xl"
  />

  <!-- Share the art, title and description tracks within each row. A wrapped
       translation expands just that track for all its neighbours. -->
  <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
    <li
      v-for="(feature, index) in features"
      :key="feature.to"
      class="row-span-3 grid min-w-0 grid-rows-subgrid"
      :class="index < 2 ? 'lg:col-span-3' : 'lg:col-span-2'"
    >
      <NuxtLink
        :to="localeLink(feature.to)"
        class="group row-span-3 grid grid-rows-subgrid rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
      >
        <UiCard
          class="row-span-3 grid grid-rows-subgrid gap-2 pt-0 transition-colors group-hover:border-primary/50"
        >
          <LandingFeatureArt :icon="feature.icon" />
          <UiCardTitle
            class="flex items-start gap-3 px-6 text-lg leading-snug tracking-tight"
          >
            <Icon
              v-if="feature.icon"
              :name="feature.icon"
              class="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            {{ feature.title }}
            <Icon
              name="lucide:arrow-right"
              class="mt-1 ms-auto size-4 shrink-0 text-muted-foreground transition group-hover:text-primary motion-safe:group-hover:translate-x-1"
              aria-hidden="true"
            />
          </UiCardTitle>
          <UiCardDescription
            class="min-h-[3lh] px-6 text-pretty leading-relaxed max-[28rem]:min-h-[4lh]"
          >
            {{ feature.description }}
          </UiCardDescription>
        </UiCard>
      </NuxtLink>
    </li>
  </ul>
</template>
