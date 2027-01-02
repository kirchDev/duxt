import { fileURLToPath } from 'node:url';
import type { Nuxt } from '@nuxt/schema';
import { build } from 'esbuild';
import { addTemplate } from 'nuxt/kit';

/** Inline on /create or a demo entry page. Use the same decoder, contrast checks and colour
 * derivation as the controls, without waiting for the Vue application. */
export default function wwwCreateBoot(_options: unknown, nuxt: Nuxt) {
  addTemplate({
    filename: 'create-boot.ts',
    write: true,
    async getContents() {
      const { outputFiles } = await build({
        absWorkingDir: nuxt.options.rootDir,
        entryPoints: ['app/create/boot.ts'],
        tsconfig: fileURLToPath(
          new URL('../app/create/tsconfig.json', import.meta.url)
        ),
        alias: { '@duxt': nuxt.options.alias['@duxt']! },
        bundle: true,
        minify: true,
        target: 'es2022',
        write: false
      });
      return `export default ${JSON.stringify(outputFiles[0]!.text)};`;
    }
  });
}
