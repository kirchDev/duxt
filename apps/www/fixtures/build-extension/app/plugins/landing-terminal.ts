/**
 * `?fixture-landing=terminal` exercises mixed tabs and a terminal in a band.
 * `terminal-short` and `terminal-long` each show one transcript in the hero.
 * Check builds only, like `landing-wide.ts`.
 */
export default defineNuxtPlugin({
  name: 'duxt-fixture-landing-terminal',
  enforce: 'pre',
  setup() {
    const shape = useRequestURL().searchParams.get('fixture-landing');
    if (
      shape !== 'terminal' &&
      shape !== 'terminal-short' &&
      shape !== 'terminal-long'
    )
      return;

    const short = {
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
    } satisfies DuxtDemoTerminalTab;

    const long = {
      label: 'Long transcript',
      title: 'pnpm test',
      terminal: [
        { command: 'pnpm test' },
        {
          output: [
            '',
            ' RUN  v5.1.2 ~/projects/acme',
            '',
            ...[
              'config',
              'routing',
              'pages',
              'navigation',
              'sidebar',
              'search',
              'locales',
              'versions',
              'links',
              'markdown',
              'headings',
              'frontmatter',
              'images',
              'code',
              'terminal',
              'feeds',
              'metadata',
              'redirects'
            ].map((file) => ` ✓ tests/${file}.test.ts (4 tests)`),
            '',
            ' Test Files  18 passed (18)',
            '      Tests  72 passed (72)'
          ].join('\n')
        }
      ]
    } satisfies DuxtDemoTerminalTab;

    const duxt = useAppConfig().duxt as DuxtConfig;
    duxt.landing = {
      ...duxt.landing,
      demo: {
        tabs:
          shape === 'terminal'
            ? [
                short,
                { label: 'Guide', to: '/getting-started/installation' },
                {
                  label: 'Recording',
                  cast: '/fixture-assets/terminal.cast',
                  speed: 2
                }
              ]
            : [shape === 'terminal-short' ? short : long]
      },
      ...(shape !== 'terminal'
        ? {}
        : {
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
          })
    };
  }
});
