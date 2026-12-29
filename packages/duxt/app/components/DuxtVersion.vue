<script setup lang="ts">
import { cn } from '@duxt/lib/utils';
import { buttonVariants } from '@duxt/components/ui/button';
/**
 * The version being read: a badge when there is nothing to choose, a menu when
 * there is. The sidebar head and the mobile sheet draw it; the header does not
 * (#271).
 *
 * `block` is their full-width control: in a column of navigation rows a bare
 * pill reads as a label rather than as something to press. `badge` is the
 * inline pill, for a layout that wants one.
 */
const props = withDefaults(defineProps<{ variant?: 'badge' | 'block' }>(), {
  variant: 'badge'
});

const duxt = useDuxtConfig();
const path = useDuxtPath();
const routerPath = useDuxtRouterPath();
const localeLink = useDuxtLink();
const { source } = useDuxtCollection();

/**
 * Versions come from the resolved source manifest, so the control can only
 * offer what has a collection behind it, and only for the repository being
 * read — one project's versions say nothing about another's. The list itself
 * is `useDuxtVersion`'s, because the sheet asks for it too — see
 * `versionChoices`.
 */
const { choices: versions } = useDuxtVersion();

const current = computed(() =>
  sourceForPath(
    path.value,
    versions.value.map((version) => ({
      ...version,
      prefix: choicePrefix(version.to)
    }))
  )
);

const label = computed(() => current.value?.label ?? duxt.version);

const { t, te } = useI18n();

/**
 * The caption beside an entry.
 *
 * The list carries a translation KEY where the layer wrote one
 * (`duxt.version.status.deprecated`) and a plain word where a consumer did, so
 * a key that resolves is translated and anything else is shown as written.
 * `asText` because the config type keeps `DuxtText` even though
 * `useDuxtConfig` has already collapsed it to a string.
 */
function caption(version: DuxtReadonlyLink) {
  const value = asText(version.description);
  if (!value) return undefined;

  return te(value) ? t(value) : value;
}

/**
 * The pages this one would become in each version, checked where they may not
 * exist.
 *
 * Editions may remove ordinary pages and generated endpoints too. A missing
 * target lands at that edition's root instead of a URL nobody serves.
 *
 * Nothing is read after the first `await` but plain values captured before it —
 * the rule `tests/async-data-context.test.ts` holds.
 */
const { data: missing } = useAsyncData(
  () => `duxt-version-missing-${path.value}`,
  async () => {
    // A key for the page being LEFT, in the browser, is a lookup nobody reads:
    // the header asks it for a tick after Nuxt released that page's data, and
    // answering it loaded every version's collection into the browser on each
    // navigation. `null` is "not asked", which the links read as nothing gone.
    if (import.meta.client && path.value !== routerPath.value) return null;

    const sources = duxt.resolvedSources ?? [];
    const own = source.value;
    // A source's root IS the root of every one of its versions, so there is
    // nothing to look up — and the unprefixed source's root is `/`, not its
    // empty prefix. Comparing against the raw prefix sent the landing page
    // through every version's collection, restoring all of them on a cold
    // server before its first byte.
    if (!own || path.value === (own.prefix || '/')) {
      return [];
    }

    const from = current.value?.to;
    const targets = versions.value.map((version) =>
      versionPath(path.value, from, version.to ?? '/')
    );

    return missingTargets(
      targets,
      async (target) => {
        const owner = sourceForPath(target, sources);
        if (!owner) return false;

        return !!(await queryCollection(owner.collection as DuxtCollectionArg)
          .path(target)
          .select('path')
          .first());
      },
      import.meta.server
    );
  },
  // No `watch: [path]`: the key already follows the path, and a key change
  // reads the arriving page's payload. A watcher fires on its own and refetches
  // past that payload — in the browser, through every version's collection.
  { default: () => [] }
);

/**
 * Same page, other version: swap the prefix rather than jumping to its root —
 * unless the target never published that page, in which case its own root,
 * with the page named for `DuxtVersionNotice`. A configured entry that no source
 * here serves has no page to draw that notice.
 */
function pathIn(version: DuxtReadonlyLink) {
  const to = version.to ?? '/';
  const served =
    versionServing(to, versions.value, duxt.resolvedSources ?? [])?.to ===
    version.to;

  return localeLink(
    (served ? versionSwitchLink : versionSwitchPath)(
      path.value,
      current.value?.to,
      to,
      new Set(missing.value ?? [])
    )
  );
}
</script>

<template>
  <UiDropdownMenu v-if="versions.length > 1">
    <!-- The trigger is a real <button>, with the Badge inside it. reka-ui puts
         `aria-haspopup` and `aria-expanded` on whatever element it is handed,
         and a <span> is allowed neither — which axe reports and a screen
         reader acts on. -->
    <UiDropdownMenuTrigger as-child>
      <!-- ONE LINE, THE HEIGHT OF THE SEARCH FIELD ABOVE IT (#221): the same
           small outline button, so the two controls of the sidebar head read
           as a pair rather than a field and a card. The VERSION LEADS; the
           version's lifecycle ("default", "maintenance") follows as a small
           badge where it has one. Where it has none, "Version" is still read
           out after the number, so a screen reader hears what it always did —
           only the eye loses the word it did not need. -->
      <button
        v-if="props.variant === 'block'"
        type="button"
        data-duxt-version-trigger
        :class="
          cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            'w-full justify-start font-normal'
          )
        "
      >
        <Icon
          name="lucide:git-branch"
          class="size-4 shrink-0 text-muted-foreground"
        />

        <!-- The NUMBER is what the reader came for, so it keeps its width and
             the caption gives way: a consumer's caption is free text, and a
             long one used to take the whole line, leaving the version at zero
             width and the chevron outside the button (review of #221). The
             caption shrinks and truncates instead, and its full text stays in
             the accessible name and in `title`. The label's `me-auto` sets
             the caption against the chevron, in the column the menu's
             lifecycle words below it use. -->
        <span
          data-duxt-version-label
          class="max-w-[60%] ltr:mr-auto rtl:ml-auto shrink-0 truncate font-mono text-sm font-medium"
        >
          <DuxtBidi :text="label" />
        </span>
        <UiBadge
          v-if="current && caption(current)"
          data-duxt-version-caption
          variant="secondary"
          :title="caption(current)"
          class="min-w-0 shrink justify-start px-1.5 py-0 text-[10px] font-normal"
        >
          <span class="truncate">{{ caption(current) }}</span>
        </UiBadge>
        <span v-else class="sr-only">{{ $t('duxt.version.label') }}</span>

        <Icon
          name="lucide:chevrons-up-down"
          data-duxt-version-chevron
          class="size-4 shrink-0 text-muted-foreground"
        />
      </button>

      <button v-else type="button" class="cursor-pointer">
        <UiBadge
          variant="secondary"
          class="gap-1 font-mono text-[10px] hover:bg-accent"
        >
          <DuxtBidi :text="label" />
          <Icon name="lucide:chevron-down" class="size-3 opacity-60" />
        </UiBadge>
      </button>
    </UiDropdownMenuTrigger>

    <!-- A project with thirty versions would otherwise open a menu the height
         of the window: reka's available-height only stops it at the viewport
         edge. `min()` keeps that cap and adds a shorter one, so the list
         scrolls at about ten entries instead of filling the screen. -->
    <UiDropdownMenuContent
      align="start"
      :portal="props.variant !== 'block'"
      class="max-h-[min(20rem,var(--reka-dropdown-menu-content-available-height))]"
      :class="
        props.variant === 'block'
          ? 'w-[var(--reka-dropdown-menu-trigger-width)]'
          : 'w-44'
      "
    >
      <UiDropdownMenuItem
        v-for="version in versions"
        :key="version.to"
        @select="navigateTo(pathIn(version))"
      >
        <Icon
          name="lucide:check"
          class="size-3.5"
          :class="version.label === current?.label ? '' : 'opacity-0'"
        />
        <span class="font-mono text-xs"
          ><DuxtBidi :text="version.label"
        /></span>
        <!-- The same badge the trigger draws, so the entry being read and its
             line in the list say their lifecycle the same way. -->
        <UiBadge
          v-if="caption(version)"
          variant="secondary"
          class="ms-auto px-1.5 py-0 text-[10px] font-normal"
        >
          {{ caption(version) }}
        </UiBadge>
      </UiDropdownMenuItem>
    </UiDropdownMenuContent>
  </UiDropdownMenu>

  <!-- Nothing to choose: the project's own version, stated rather than offered.
       Always the badge, `block` included — a bordered box with a caption and no
       control in it looks like a select that has stopped working, and the sheet
       puts this one beside the brand rather than in the switcher's strip. -->
  <UiBadge
    v-else-if="duxt.version"
    variant="secondary"
    class="font-mono text-[10px]"
  >
    <DuxtBidi :text="label" />
  </UiBadge>
</template>
