import { createRequire } from 'node:module';
import { defineConfig } from 'vitest/config';

// The two packages a site gets through `@nuxtjs/i18n`, found the way it finds
// them: this layer declares neither.
const duxt = createRequire(new URL('../duxt/package.json', import.meta.url));
const vueI18n = createRequire(duxt.resolve('@nuxtjs/i18n')).resolve('vue-i18n');

export default defineConfig({
  resolve: {
    alias: {
      'vue-i18n': vueI18n,
      '@intlify/core-base': createRequire(vueI18n).resolve('@intlify/core-base')
    }
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' }
});
