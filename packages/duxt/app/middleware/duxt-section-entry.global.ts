import sectionTargets from '#build/duxt-section-targets.mjs';

/** Use the router for an old section URL even when no page matches its path. */
export default defineNuxtRouteMiddleware((to) => {
  if (import.meta.server) return;
  const target = sectionTargets[to.path.replace(/\/+$/, '')];
  if (target)
    return navigateTo(
      { path: target, query: to.query, hash: to.hash },
      { replace: true }
    );
});
