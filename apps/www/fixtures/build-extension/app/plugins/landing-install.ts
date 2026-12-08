/**
 * The landing page's install command in two other shapes, for one request
 * (#266); duxt.app offers one per package manager. Check builds only, like
 * `landing-wide.ts`.
 *
 * - `?fixture-landing=install`: choices for several systems;
 * - `?fixture-landing=command`: a plain string.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  const shape = route.query['fixture-landing'];
  if (shape !== 'install' && shape !== 'command') return;
  const duxt = useAppConfig().duxt as DuxtConfig;
  if (shape === 'command') {
    duxt.landing = { ...duxt.landing, command: 'npx acme init' };
    return;
  }
  duxt.landing = {
    ...duxt.landing,
    command: {
      sync: 'fixture-install',
      choices: [
        { label: 'npm', command: 'npm install --global acme' },
        { label: 'Homebrew', command: 'brew install acme', os: ['macos'] },
        {
          label: 'Install script',
          icon: 'simple-icons:curl',
          command:
            'curl -fsSL https://example.com/acme/install.sh -o install.sh\nsh install.sh\nacme --version',
          os: ['macos', 'linux']
        },
        { label: 'Windows', command: 'winget install acme', os: ['windows'] }
      ]
    }
  };
});
