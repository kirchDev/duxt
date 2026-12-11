import type { Nuxt } from '@nuxt/schema';

const workerEntry = '#duxt/worker-entry';
const events = ['fetch', 'scheduled', 'email', 'queue', 'tail', 'trace'];

/** Leave Nitro's runtime initialization to the first Cloudflare event. */
export default function duxtWorkerStartup(_options: unknown, nuxt: Nuxt) {
  nuxt.hook('nitro:init', ({ options }) => {
    if (
      options.preset !== 'cloudflare-module' ||
      options.dev ||
      options.static ||
      options._config.entry ||
      options.rollupConfig?.input
    )
      return;

    // Nitro resolves environment overrides for every route rule and builds
    // its matcher as soon as the runtime loads. Keep both out of module
    // startup while still letting Nitro handle redirects and all other events.
    const nitroEntry = JSON.stringify(options.entry);
    options.virtual[workerEntry] = `
      let worker;
      const load = () => worker ??= import(${nitroEntry}).then(mod => mod.default);
      export default {
        ${events
          .map(
            (event) =>
              `async ${event}(...args) { return (await load()).${event}(...args); }`
          )
          .join(',\n')}
      };
    `;
    options.entry = workerEntry;
  });
}
