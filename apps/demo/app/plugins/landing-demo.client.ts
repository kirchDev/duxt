export default defineNuxtPlugin(() => {
  if (window.parent === window) return;

  const isDemo = () => window.location.pathname.endsWith('/docs/v2.x/versions');
  if (!isDemo()) return;

  const sheet = useDuxtSheet();

  onNuxtReady(async () => {
    if (!isDemo()) return;

    if (window.matchMedia('(width < 64rem)').matches) {
      sheet.openScope();
      await nextTick();
    }

    const trigger = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-duxt-version-trigger]'
      )
    ).find((button) => button.checkVisibility());

    if (trigger?.getAttribute('aria-expanded') === 'false') {
      trigger.click();
    }
  });
});
