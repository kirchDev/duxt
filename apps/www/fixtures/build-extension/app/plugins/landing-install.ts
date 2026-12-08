/**
 * `?fixture-landing=install` gives the landing page several install commands
 * for one request (#266); duxt.app has one. Check builds only, like
 * `landing-wide.ts`.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute();
  if (route.query['fixture-landing'] !== 'install') return;
  const duxt = useAppConfig().duxt as DuxtConfig;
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
