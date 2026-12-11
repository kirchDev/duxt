/**
 * `?fixture-landing=terminal` puts terminal sessions on the landing page for
 * one request (#263): beside a page in the hero window, and in a band. duxt.app
 * shows none there. Check builds only, like `landing-wide.ts`.
 */
export default defineNuxtPlugin({
  name: 'duxt-fixture-landing-terminal',
  enforce: 'pre',
  setup() {
    if (useRequestURL().searchParams.get('fixture-landing') !== 'terminal')
      return;

    const duxt = useAppConfig().duxt as DuxtConfig;
    duxt.landing = {
      ...duxt.landing,
      demo: {
        tabs: [
          {
            label: 'Terminal',
            title: 'gitignore-sync',
            terminal: [
              { prompt: '~/projects $' },
              { command: 'gitignore-sync init' },
              {
                output: {
                  'en-GB': 'Found: Node, Nuxt',
                  'de-DE': 'Gefunden: Node, Nuxt'
                }
              },
              { confirm: 'Use them?', answer: true }
            ]
          },
          { label: 'Guide', to: '/getting-started/installation' },
          { label: 'Recording', cast: '/demo/terminal.cast', speed: 2 }
        ]
      },
      showcase: [
        {
          title: 'In a band',
          demo: {
            type: 'terminal',
            terminal: [
              { command: 'forgemap cd web' },
              { prompt: '~/projects/acme/web $' }
            ]
          }
        }
      ]
    };
  }
});
