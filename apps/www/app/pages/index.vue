<script setup lang="ts">
import entries from '#build/duxt-gallery-entries.mjs';
import echo from '#build/duxt-landing-echo';

const {
  duxt,
  landing,
  firstSection,
  badge,
  demoTabs,
  demoHeight,
  poster,
  featureGridKey,
  blocks
} = useDuxtConfiguredLanding();
const { locale } = useI18n();
useDuxtLandingSeo();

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

const requestUrl = useRequestURL({
  xForwardedHost: true,
  xForwardedProto: true
});
// Nitro's prerender request uses localhost. Published assets use the site URL.
const prerenderOrigin = import.meta.prerender
  ? useRuntimeConfig().public.i18n.baseUrl
  : undefined;
// A prerendered landing page can be previewed at a different origin.
// Hydrate the URL printed in the HTML, then send requests to this server.
const origin = useState('landing-echo-origin', () =>
  typeof prerenderOrigin === 'string' && prerenderOrigin
    ? prerenderOrigin
    : requestUrl.origin
);
onMounted(() => {
  origin.value = requestUrl.origin;
});
const servers = computed(() => [
  { url: new URL('/api/landing', origin.value).href }
]);

function isGallery({ demo }: DuxtResolved<DuxtShowcase>) {
  return (
    demo.type === 'component' && demo.name === 'DuxtLandingShowcaseGallery'
  );
}

function isEcho({ demo }: DuxtResolved<DuxtShowcase>) {
  return (
    demo.type === 'operation' &&
    demo.to === '/demo/openapi/demo/echoconsignment'
  );
}
</script>

<template>
  <DuxtLandingShell :wide="landing?.wide" :pad-bottom="!landing?.closing">
    <div class="grid grid-cols-1 [row-gap:inherit]">
      <DuxtLandingHero
        :headline="landing?.headline ?? duxt.title"
        :description="landing?.description"
        :badge="badge"
        :actions="landing?.actions"
        :fallback-to="firstSection"
        :command="landing?.command"
        :stats="landing?.stats"
      />
      <DuxtLandingDemo
        heading-id="duxt-demo"
        :tabs="demoTabs"
        :height="demoHeight"
        :poster="poster"
        prefetch
      />
    </div>

    <template
      v-for="block in blocks"
      :key="block?.bands[0]?.index ?? featureGridKey"
    >
      <DuxtLandingTabs
        v-if="block?.heading"
        :heading="block.heading"
        :bands="block.bands"
      >
        <template #operation="operation">
          <DuxtLandingApi
            v-if="isEcho(operation.showcase)"
            v-bind="operation"
            :operation="echo.operation"
            :security-schemes="echo.securitySchemes"
            :servers="servers"
          />
          <DuxtOperationDemo v-else v-bind="operation" />
        </template>
      </DuxtLandingTabs>
      <DuxtLandingShowcase v-else-if="block" v-bind="block.bands[0]!">
        <template v-if="isGallery(block.bands[0]!.showcase)" #demo>
          <DuxtLandingShowcaseGallery :entries="entries" />
        </template>
        <template #operation="operation">
          <DuxtLandingApi
            v-if="isEcho(operation.showcase)"
            v-bind="operation"
            :operation="echo.operation"
            :security-schemes="echo.securitySchemes"
            :servers="servers"
          />
          <DuxtOperationDemo v-else v-bind="operation" />
        </template>
      </DuxtLandingShowcase>
      <DuxtLandingSection
        v-else-if="landing?.features?.length"
        heading-id="duxt-features"
      >
        <template #heading="{ id }">
          <DuxtLandingProse
            :heading-id="id"
            :prose="{
              ...intro,
              title: landing.featuresTitle!,
              icon: 'lucide:blocks'
            }"
            class="mb-8 max-w-3xl"
          />
        </template>
        <DuxtLandingFeatures :features="landing.features" illustrated>
          <template #art="{ feature }">
            <DuxtLandingFeatureArt
              :icon="feature.icon"
              package-name="@kirchdev/duxt"
              :sources="[
                { label: 'docs/', icon: 'lucide:folder' },
                { label: 'acme/api', icon: 'lucide:git-branch' },
                { label: 'acme/cli', icon: 'lucide:git-branch' }
              ]"
              :logo="{ src: '/wordmark.svg', srcDark: '/wordmark-dark.svg' }"
              :versions="['v1.x', 'v2.x', 'main']"
              :languages="['en-GB', 'de-DE', 'fr-FR', 'pt-BR']"
            />
          </template>
        </DuxtLandingFeatures>
      </DuxtLandingSection>
    </template>

    <DuxtLandingHighlights
      heading-id="duxt-highlights"
      :title="landing?.highlightsTitle"
      :items="landing?.highlights"
      :groups="landing?.highlightGroups"
    />
    <DuxtLandingClosing
      v-if="landing?.closing"
      heading-id="duxt-closing"
      v-bind="landing.closing"
      :command="landing.command"
      :fallback-to="firstSection"
    />
  </DuxtLandingShell>
</template>
