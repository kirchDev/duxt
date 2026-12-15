export default defineNuxtPlugin(() => {
  const frame = window.frameElement;
  if (!frame?.closest('[aria-labelledby="duxt-demo"]')) return;

  const isDemo = () => window.location.pathname.endsWith('/demo/v2.x/versions');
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
