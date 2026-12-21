import { defineConfig } from 'taze';

export default defineConfig({
  // Also scan standalone starter manifests. Their duxt range follows releases.
  recursive: true,
  ignoreOtherWorkspaces: false,
  ignorePaths: ['**/node_modules/**'],
  packageMode: { '@kirchdev/duxt': 'ignore' }
});
