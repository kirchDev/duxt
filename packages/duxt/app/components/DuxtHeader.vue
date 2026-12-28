<script setup lang="ts">
import { useMounted } from '@vueuse/core';
import UiSheetFooter from './ui/sheet/SheetFooter.vue';
import UiSheetHeader from './ui/sheet/SheetHeader.vue';
import Sidebar from './ui/sidebar/Sidebar.vue';
// Vite can prebundle the sidebar barrel while Nuxt loads SidebarProvider.vue
// directly. Import the shared context from the same source as the provider.
import { useSidebar } from './ui/sidebar/utils';

const duxt = useDuxtConfig();
const colorMode = useColorMode();
const path = useDuxtPath();
const paths = useDuxtMenuPaths();
const localeLink = useDuxtLink();
const landingOnly = duxt.deployment === 'landing';
const docsLink = landingOnly ? useDuxtDocsLink() : undefined;
const { t } = useI18n();

const themeLabel = computed(() =>
  colorMode.value === 'dark' ? t('duxt.theme.toLight') : t('duxt.theme.toDark')
);

const navigation = landingOnly ? ref([]) : (await useDuxtNavigation()).data;

// Nitro's HTML crawler treats v0.1.0 as a file with extension .0 and skips it.
// Register known pages explicitly so their HTML and Nuxt payloads are emitted.
// The navigation holds one version's pages, and the version menu draws no
// link: the other versions are named by their roots — see `versionRoots`.
// A utility page prerendered on its own opts out: on a server-rendered site its
// one seed would otherwise freeze the whole navigation at the build's origin.
if (
  import.meta.prerender &&
  !landingOnly &&
  useRoute().meta.prerenderNavigation !== false
) {
  const sources = duxt.resolvedSources ?? [];
  prerenderRoutes(
    [
      ...navigationPagePaths(navigation.value ?? []),
      ...versionRoots(sources, sourceForPath(path.value, sources))
    ].map((path) => localeLink(path)!)
  );
}

// The mobile sheet shows the same branch the sidebar does, under the scope
// label the context bar shows (#197).
const scope = useDuxtScope(navigation);
const {
  items,
  groups,
  current: currentSection,
  collapsible,
  mode,
  label: scopeLabel
} = scope;
// Decision logs that are sections of their own, and where the reader is (#265).
const { logs, lookup } = useDuxtSectionRow();
const scopeLink = computed<DuxtReadonlyLink>(() => ({
  label: scopeLabel.value,
  icon: currentSection.value?.icon
}));

const { toggle: toggleTheme } = useDuxtThemeToggle();

/**
 * An entry with neither `to` nor children means "the documentation".
 *
 * The layer's own "Docs" entry ships without a `to` on purpose: where the
 * documentation lives depends on the consumer's prefixes, which the layer
 * cannot know. Resolving it to the first section here is what makes the default
 * navbar work on a versioned site and on a flat one alike — and every place
 * that renders a navigation entry has to go through this, or the entry renders
 * as an anchor with no href.
 */
function linkTarget(link: DuxtReadonlyLink) {
  if (docsLink && (link.docs || !link.to)) return docsLink(link.to);
  return localeLink(link.to ?? menuAnchor(duxt.sections?.[0] ?? {}) ?? '/');
}

function isActive(to?: string) {
  return Boolean(
    to && to !== '/' && paths.value.some((path) => path.startsWith(to))
  );
}

/**
 * Whether a navbar entry owns the page — which for "the documentation" is not
 * the same question as whether its href matches.
 *
 * A `to`-less entry resolves to the FIRST section so the link goes somewhere,
 * and reusing that resolved href for the highlight was wrong: it lit "Docs"
 * only inside section one and left the navbar showing nothing at all on every
 * other section, which is exactly where a reader most needs to see where they
 * are. Such an entry stands for the whole documentation, so it is active
 * wherever ANY section is.
 */
function entryActive(link: DuxtReadonlyLink) {
  if (link.to) return isActive(link.to);

  // THE ROOT AREA'S sections, not every entry the site declared: a to-less
  // entry stands for the documentation, and on a site with a second source the
  // list also holds that source's parts — which would light "Docs" on a page
  // that is not documentation at all, beside the entry that really owns it.
  //
  // AT THE READER'S EDITION, and only inside the root area: the sections are
  // written at the default edition, so on `/v0.2.0/concepts` none of them
  // prefixed the page and "Docs" went dark on every other version.
  const sources = duxt.resolvedSources ?? [];
  if (areaForPath(path.value, sources) !== areaForPath('/', sources)) {
    return false;
  }

  return [
    ...sectionsForPath(duxt.sections ?? [], sources, path.value),
    ...logs.value
  ].some((section) =>
    menuTargets(section).some((to) => to !== '/' && lookup.value.startsWith(to))
  );
}

/**
 * The sheet is controlled so that navigating closes it.
 *
 * Watching the route rather than binding a close to every link: the sheet holds
 * four kinds of them — the navbar entries, their children, the sections, and
 * `DuxtNavigation`'s whole tree — and that last one also renders in the desktop
 * sidebar, where a `SheetClose` has no dialog to talk to. One watcher covers
 * them all, and leaves an external link (which does not move the route) alone.
 */
// Whether the version is something to pick or something to state — it decides
// where the sheet puts it, so the sheet has to ask before it renders either.
const { switchable } = useDuxtVersion();
// Below lg the sidebar head is gone, so the sheet carries the editions (#194).
const { options: editions } = useDuxtEdition();

// A layout with a sidebar head carries search there from lg up. Below lg the
// sidebar is gone, and a page without one never had it, so the header keeps
// search in those cases.
const sidebarHead = inject(duxtSidebarHeadKey, ref(false));

// The page's outline, on the end side below `xl` where the contents column is
// gone — the same sidebar as the menu, mirrored. The page publishes its
// headings (`DuxtPageOutline`); the button shows only where it marked some.
const { links: outlineLinks, open: outlineOpen } = useDuxtOutline();

// Shared, so a control outside the header can open the sheet.
const { open: sheetOpen, atScope } = useDuxtSheet();
const router = useRouter();

watch(sheetOpen, (open) => {
  if (!open) atScope.value = false;
});

// Closed by navigating, the page takes focus; closed any other way, it goes
// back to the burger that opened it — the sheet has no trigger of its own to
// return it to, since the button sits outside the sidebar.
let navigated = false;
// The router's address, not `useRoute()`: that one belongs to the layout, and a
// page in another layout replaces this header before it changes. `sync`, so the
// shared state is closed before the next header reads it.
watch(
  () => router.currentRoute.value.fullPath,
  () => {
    if (sheetOpen.value) navigated = true;
    sheetOpen.value = false;
    outlineOpen.value = false;
  },
  { flush: 'sync' }
);
const menuButton = useTemplateRef<{ $el: HTMLElement }>('menuButton');
const outlineButton = useTemplateRef<{ $el: HTMLElement }>('outlineButton');
// The outline's links are anchors on this page: the route's hash changes and
// the watcher above closes the sheet, and the heading jumped to is where the
// reader is. Closed any other way, focus goes back to its button.
watch(outlineOpen, (open) => {
  if (open) return;
  setTimeout(() => {
    const active = document.activeElement;
    if (!active || active === document.body) outlineButton.value?.$el?.focus();
  });
});
watch(sheetOpen, (open) => {
  if (open) return;
  const skip = navigated;
  navigated = false;
  if (skip) return;
  setTimeout(() => {
    const active = document.activeElement;
    if (!active || active === document.body) menuButton.value?.$el?.focus();
  });
});

// The menu is shadcn's sidebar in its sheet form: below `lg`, where the burger
// is drawn and the desktop column and navbar are gone. Rendered only there —
// from `lg` up the layout draws the column itself, and the sidebar's own
// desktop form would be a second one. The provider closes the sheet when the
// window widens past the breakpoint, so it cannot reappear on the way back.
// `useDuxtSheet()` stays the one switch other controls open it with.
const sheetSidebar = (open: Ref<boolean>) =>
  defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const { isMobile, openMobile, setOpenMobile } = useSidebar();
      watch(open, (value) => setOpenMobile(value), { immediate: true });
      watch(openMobile, (value) => {
        open.value = value;
      });
      // After hydration: the server cannot know the width, and a closed sheet
      // draws nothing, so waiting for the mount costs nothing but a mismatch.
      const mounted = useMounted();
      return () =>
        mounted.value && isMobile.value ? h(Sidebar, attrs, slots) : null;
    }
  });
const MenuSidebar = sheetSidebar(sheetOpen);

const OutlineSidebar = sheetSidebar(outlineOpen);

// The navbar entries as links, plus only the sections no entry stands for —
// see `buildSheetNavigation`. Without the sections the edition being read does
// not have — see `sectionsInEdition`.
const sheet = computed(() =>
  buildSheetNavigation(
    duxt.navigation,
    [
      ...sectionsInEdition(
        duxt.sections ?? [],
        duxt.resolvedSources ?? [],
        path.value,
        navigation.value
      ),
      ...logs.value
    ],
    duxt.resolvedSources
  )
);

/** A group owns the page when any of its children does. */
function groupActive(link: DuxtReadonlyLink) {
  return menuOwns(link, ...paths.value);
}

const sheetLevels = useTemplateRef('sheetLevels');

function openLevel(link: DuxtReadonlyLink, event: Event) {
  sheetLevels.value?.drill(link, event);
}

function openScope(event: Event) {
  sheetLevels.value?.drill(scopeLink.value, event, true);
}

/** `page` for the page itself, `true` for the branch holding it. */
function current(to?: string) {
  if (path.value === to) return 'page';
  return isActive(to) ? 'true' : undefined;
}

/**
 * Every layout draws its own header, so a route into another layout mounts a
 * new one under a pointer that is already there. The link under it is hovered
 * from the first frame, but its background faded in from nothing, and the
 * hover the reader was looking at blinked out for a moment. Transitions stay
 * off until the header has painted once.
 */
const settling = ref(true);
onMounted(() =>
  requestAnimationFrame(() =>
    requestAnimationFrame(() => (settling.value = false))
  )
);
</script>

<template>
  <!-- The margin keeps the header under a notice taller than the window, past
       the end of the page. The element after it gives the page that room back. -->
  <header
    v-bind="$attrs"
    class="sticky top-(--duxt-announcement-height) z-50 -mb-(--duxt-announcement-height) w-full border-b bg-background/95 backdrop-blur-md"
    :data-duxt-settling="settling || undefined"
  >
    <!-- One row: identity and site-wide controls. The sections and the version
         sit in the sidebar head beside the tree they change. -->
    <div
      class="mx-auto grid h-14 max-w-(--duxt-container-width) grid-cols-[auto_1fr_auto] items-center gap-2 px-4 sm:gap-4 lg:grid-cols-[1fr_auto_1fr] lg:px-8"
    >
      <div class="flex items-center gap-2">
        <UiSidebarProvider mobile-query="(width < 64rem)" class="contents">
          <UiButton
            variant="ghost"
            size="icon"
            ref="menuButton"
            class="max-sm:-ms-2 lg:hidden"
            :aria-label="$t('duxt.nav.open')"
            :aria-expanded="sheetOpen"
            @click="sheetOpen = true"
          >
            <Icon name="lucide:menu" class="size-5" />
          </UiButton>
          <MenuSidebar
            side="start"
            :title="duxt.title"
            :description="$t('duxt.nav.menu')"
            mobile-class="flex w-80 flex-col gap-0 bg-background p-0 [&>button]:flex"
          >
            <UiSheetHeader class="border-b pe-14">
              <div class="flex items-center gap-2">
                <NuxtLink
                  :to="localeLink('/')"
                  :aria-label="duxt.logo?.alt || duxt.title"
                  class="flex items-center gap-2"
                  @click="sheetOpen = false"
                >
                  <DuxtBrand />
                </NuxtLink>

                <!-- One version and no choice: a fact about the project, so it
                     sits with the identity as a badge rather than filling a
                     strip of its own with a control that cannot be used. Only
                     text, so a heading may hold it. -->
                <DuxtVersion v-if="!switchable" />
              </div>
            </UiSheetHeader>

            <!-- Its own strip under the header rather than beside the brand:
                 the close button owns that corner, and the version is a control
                 the reader operates, not part of the identity. -->
            <!-- The editions above the version; with a scope they move into
                 it with the version (#194, #197). -->
            <div v-if="editions.length > 1 && !scopeLabel" class="border-b p-4">
              <DuxtEditionSwitch />
            </div>

            <!-- With a scope the version moves into it, beside the tree it
                 switches (#197). -->
            <div v-if="switchable && !scopeLabel" class="border-b p-4">
              <DuxtVersion variant="block" />
            </div>

            <!-- Everything the desktop header and sidebar hold, in nested
                 levels: the navbar links and the sections, and the reader's
                 scope — version and tree — as a level of its own. On a phone
                 the sidebar is hidden, so without this none of it is
                 reachable. -->
            <!-- Picker mode opens on the reader's scope where the page has one,
                 the site's top level one step back; elsewhere on the top level.
                 Groups mode opens on the tree, the site's navigation below it
                 (#197). -->
            <DuxtSheetDrill
              ref="sheetLevels"
              :scope="mode === 'picker' && scopeLabel ? scopeLink : undefined"
            >
              <template v-if="scopeLabel && mode === 'groups'">
                <DuxtSheetScope
                  :items="items"
                  :groups="groups"
                  :current="currentSection"
                  :collapsible="collapsible"
                  :switchable="switchable"
                />
                <div class="mt-6 border-t pt-4" />
              </template>

              <button
                v-else-if="scopeLabel"
                type="button"
                data-duxt-sheet-scope-trigger
                class="mb-6 flex w-full cursor-pointer items-center gap-2 rounded-md border p-2 text-start text-sm font-medium transition-colors hover:bg-accent"
                @click="openScope"
              >
                <Icon
                  v-if="currentSection?.icon"
                  :name="currentSection.icon"
                  class="size-4 shrink-0 text-muted-foreground"
                />
                <span class="min-w-0 [overflow-wrap:anywhere]">{{
                  scopeLabel
                }}</span>
                <Icon
                  name="lucide:chevron-right"
                  class="ms-auto size-3.5 shrink-0 rtl:rotate-180"
                />
              </button>

              <template v-if="sheet.entries.length || duxt.links?.length">
                <p
                  class="mb-2 px-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                >
                  {{ $t('duxt.nav.menu') }}
                </p>
                <ul class="space-y-0.5 text-sm">
                  <li v-for="link in sheet.entries" :key="asText(link.label)">
                    <!-- A group opens as a level of its own rather than
                         flattening into its parent's list: on the desktop it is
                         a dropdown, and spilling its links between "Docs" and
                         "Credits" lost both the grouping and its name. -->
                    <button
                      v-if="link.children?.length"
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-accent"
                      :class="
                        groupActive(link)
                          ? 'font-medium text-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      "
                      @click="openLevel(link, $event)"
                    >
                      <Icon v-if="link.icon" :name="link.icon" class="size-4" />
                      <span class="truncate"
                        ><DuxtBidi :text="link.label"
                      /></span>
                      <Icon
                        name="lucide:chevron-right"
                        class="ms-auto size-3.5 rtl:rotate-180"
                      />
                    </button>

                    <NuxtLink
                      v-else
                      :to="linkTarget(link)"
                      :target="link.external ? '_blank' : undefined"
                      :aria-current="current(link.to)"
                      class="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors"
                      :class="
                        entryActive(link)
                          ? 'bg-accent font-medium text-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                      "
                    >
                      <Icon v-if="link.icon" :name="link.icon" class="size-4" />
                      <DuxtBidi :text="link.label" />
                      <Icon
                        v-if="link.external"
                        name="lucide:arrow-up-right"
                        class="size-3 opacity-50 rtl:-scale-x-100"
                      />
                    </NuxtLink>
                  </li>

                  <!-- Hidden from the row below lg, so this is the only place
                       they are left. -->
                  <li v-for="link in duxt.links ?? []" :key="link.to">
                    <a
                      :href="link.to"
                      target="_blank"
                      rel="noopener"
                      class="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Icon v-if="link.icon" :name="link.icon" class="size-4" />
                      <DuxtBidi :text="link.label" />
                      <Icon
                        name="lucide:arrow-up-right"
                        class="size-3 opacity-50 rtl:-scale-x-100"
                      />
                    </a>
                  </li>
                </ul>
              </template>

              <!-- Only what no entry took — see `buildSheetNavigation`. -->
              <template v-if="sheet.sections.length">
                <p
                  class="mt-6 mb-2 border-t px-2 pt-4 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase first:mt-0 first:border-t-0 first:pt-0"
                >
                  {{ $t('duxt.nav.sections') }}
                </p>
                <DuxtSheetLinks :links="sheet.sections" @drill="openLevel" />
              </template>

              <template #scope>
                <DuxtSheetScope
                  :items="items"
                  :groups="groups"
                  :current="currentSection"
                  :collapsible="collapsible"
                  :switchable="switchable"
                />
              </template>
            </DuxtSheetDrill>

            <!-- Below sm the row keeps only the brand, the burger and the
                 search, so the two settings live here. `mt-auto` on SheetFooter
                 parks them at the bottom while the tree above scrolls. -->
            <UiSheetFooter
              class="flex-row items-center justify-center gap-2 border-t sm:hidden"
            >
              <DuxtLocale />

              <UiTooltip>
                <UiTooltipTrigger as-child>
                  <UiButton
                    variant="ghost"
                    size="icon"
                    :aria-label="themeLabel"
                    @click="toggleTheme"
                  >
                    <Icon
                      :name="
                        colorMode.value === 'dark'
                          ? 'lucide:sun'
                          : 'lucide:moon'
                      "
                      class="size-4"
                    />
                  </UiButton>
                </UiTooltipTrigger>

                <UiTooltipContent side="top">
                  {{ themeLabel }}
                </UiTooltipContent>
              </UiTooltip>
            </UiSheetFooter>
          </MenuSidebar>
        </UiSidebarProvider>

        <NuxtLink
          :to="localeLink('/')"
          :aria-label="duxt.logo?.alt || duxt.title"
          data-duxt-header-brand
          class="flex min-h-6 items-center gap-2 text-[15px] font-semibold tracking-tight max-lg:wrap-anywhere max-[22.5rem]:text-sm max-[22.5rem]:[&>svg]:hidden [&>span]:line-clamp-3 [&>span]:leading-[1.2]"
        >
          <DuxtBrand />
        </NuxtLink>
      </div>

      <!-- One middle column, two occupants. The links go at the same width the
           burger arrives at, so the sheet is never a second copy of a row that
           is still on screen; the search takes the space they leave, because on
           a narrow screen it is the navigation. Below `lg` the column never
           gets narrower than the search's label. The search's icon gives way
           first, then the brand's, then a long title wraps, inside a word if it
           has to. Three lines are what the row is tall enough for; a fourth
           would put the home link over the page. -->
      <div class="flex items-center justify-center lg:min-w-0">
        <nav
          class="hidden items-center gap-0.5 text-sm lg:flex"
          :aria-label="$t('duxt.nav.main')"
        >
          <template v-for="link in duxt.navigation" :key="link.label">
            <DuxtNavigationMenu v-if="link.children?.length" :link="link">
              <UiButton
                variant="ghost"
                size="sm"
                class="gap-1.5 font-medium"
                :class="
                  groupActive(link)
                    ? 'text-foreground'
                    : 'text-muted-foreground'
                "
              >
                <DuxtBidi :text="link.label" />
                <Icon name="lucide:chevron-down" class="size-3.5 opacity-60" />
              </UiButton>
            </DuxtNavigationMenu>

            <UiButton
              v-else
              as-child
              variant="ghost"
              size="sm"
              class="font-medium"
              :class="
                entryActive(link) ? 'text-foreground' : 'text-muted-foreground'
              "
            >
              <NuxtLink
                :to="linkTarget(link)"
                :target="link.external ? '_blank' : undefined"
              >
                <DuxtBidi :text="link.label" />
                <Icon
                  v-if="link.external"
                  name="lucide:arrow-up-right"
                  class="size-3 opacity-50 rtl:-scale-x-100"
                />
              </NuxtLink>
            </UiButton>
          </template>
        </nav>

        <div class="w-full max-w-md lg:hidden">
          <DuxtSearch class="max-[24rem]:[&>svg]:hidden" />
        </div>
      </div>

      <div class="flex items-center justify-end gap-2">
        <!-- No version here, on any page or width (#271): the sidebar and the
             sheet carry it, beside the tree it changes. -->
        <div v-if="!sidebarHead" class="hidden w-56 lg:block">
          <DuxtSearch />
        </div>

        <!-- Desktop only, at the same lg split as the burger and the search: a
             touch device has no keyboard, so a sheet of keys is nothing to
             offer it — and the mobile sheet carries no copy either, since a
             sheet is a dialog and a dialog is where the global keys stand down.
             From lg up it stays the last control in this row that may give way:
             on a site with `shortcuts.singleCharacter: false` it is the key
             sheet's ONLY entry point. -->
        <DuxtShortcutsTrigger class="hidden lg:inline-flex" />

        <!-- The project links give way first: they are the only icons here the
             sheet can carry as ordinary rows, where the locale and the theme
             are controls that have to stay reachable in one tap. -->
        <UiTooltip v-for="link in duxt.links ?? []" :key="link.to">
          <UiTooltipTrigger as-child>
            <UiButton
              as-child
              variant="ghost"
              size="icon"
              class="hidden lg:inline-flex"
              :aria-label="link.label"
            >
              <a :href="link.to" target="_blank" rel="noopener">
                <Icon v-if="link.icon" :name="link.icon" class="size-4" />
              </a>
            </UiButton>
          </UiTooltipTrigger>

          <UiTooltipContent side="bottom">
            <DuxtBidi :text="link.label" />
          </UiTooltipContent>
        </UiTooltip>

        <div class="hidden sm:block">
          <DuxtLocale />
        </div>

        <UiTooltip>
          <UiTooltipTrigger as-child>
            <UiButton
              variant="ghost"
              size="icon"
              class="hidden sm:inline-flex"
              :aria-label="themeLabel"
              @click="toggleTheme"
            >
              <Icon
                :name="
                  colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'
                "
                class="size-4"
              />
            </UiButton>
          </UiTooltipTrigger>

          <UiTooltipContent side="bottom">
            {{ themeLabel }}
          </UiTooltipContent>
        </UiTooltip>

        <!-- The mirror of the burger: the page's outline below `xl`. Drawn on
             the server and hidden until a page marks an outline (`duxt.css`),
             so it neither pops in after hydration nor shows on a page with
             nothing to list. -->
        <UiSidebarProvider mobile-query="(width < 80rem)" class="contents">
          <UiButton
            ref="outlineButton"
            data-duxt-outline-trigger
            variant="ghost"
            size="icon"
            class="hidden max-sm:-me-2"
            :aria-label="$t('duxt.toc.title')"
            :aria-expanded="outlineOpen"
            @click="outlineOpen = true"
          >
            <Icon name="lucide:panel-right" class="size-5 rtl:-scale-x-100" />
          </UiButton>
          <OutlineSidebar
            side="end"
            :title="$t('duxt.toc.title')"
            :description="$t('duxt.toc.title')"
            mobile-class="w-80 gap-0 bg-background p-0 [&>button]:flex"
          >
            <DuxtOutlineNav :links="outlineLinks" />
          </OutlineSidebar>
        </UiSidebarProvider>
      </div>
    </div>
  </header>
  <div aria-hidden="true" class="h-(--duxt-announcement-height) shrink-0"></div>
</template>
