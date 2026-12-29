import type { InjectionKey, Ref } from 'vue';

const menuPathsKey: InjectionKey<Ref<string[]>> = Symbol('duxt-menu-paths');

/**
 * The addresses the page being read can be owned by — see `menuPaths`.
 *
 * Worked out by the outermost component that asks and handed down, because a
 * mega menu draws one component per entry and the manifest can hold more than
 * a hundred sources.
 */
export function useDuxtMenuPaths(): Ref<string[]> {
  const known = inject(menuPathsKey, undefined);
  if (known) return known;

  const duxt = useDuxtConfig();
  const path = useDuxtPath();
  const paths = computed(() =>
    menuPaths(path.value, duxt.resolvedSources ?? [])
  );
  provide(menuPathsKey, paths);

  return paths;
}
