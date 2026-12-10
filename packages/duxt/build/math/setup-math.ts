import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';
import duxtRemarkMath from './remark-math';
import { renderMath } from './render-math';

const assetPath = '/_duxt/math';
const stylesheet = 'katex.css';

export function setupMarkdownMath(nuxt: Nuxt) {
  const content = nuxt.options.content;
  if (!content) return;
  const href = `${nuxt.options.app.baseURL.replace(/\/$/, '')}${assetPath}/${stylesheet}`;
  const markdown = (content.build.markdown ??= {});
  // Content keys its parse cache on these options, including when math is toggled off.
  Object.assign(markdown, { duxtMath: { version: 1, href } });

  nuxt.hook('content:file:beforeParse', ({ file, parserOptions }) => {
    if (!file.path.endsWith('.md')) return;
    parserOptions.markdown = {
      ...parserOptions.markdown!,
      remarkPlugins: {
        ...parserOptions.markdown?.remarkPlugins,
        'duxt-math': { instance: duxtRemarkMath }
      }
    };
  });
  nuxt.hook('content:file:afterParse', ({ file, content }) => {
    if (!file.path.endsWith('.md')) return;
    renderMath(content.body, file.id, href);
    renderMath(content.excerpt, file.id, href);
  });

  nuxt.hook('nitro:config', (nitro) => {
    const require = createRequire(import.meta.url);
    const css = require.resolve('katex/dist/katex.min.css');
    // Nuxt clears its build directory after this hook, before Nitro copies public assets.
    const assets = join(nuxt.options.rootDir, '.data/duxt-math');
    mkdirSync(assets, { recursive: true });
    cpSync(join(dirname(css), 'fonts'), join(assets, 'fonts'), {
      recursive: true
    });
    cpSync(require.resolve('katex/LICENSE'), join(assets, 'LICENSE'));
    writeFileSync(
      join(assets, stylesheet),
      `${readFileSync(css, 'utf8')}\n${mathStyles}`
    );
    (nitro.publicAssets ??= []).push({
      dir: assets,
      baseURL: assetPath,
      maxAge: 0
    });
  });
}

const mathStyles = `
.duxt-math-display, .duxt-math-error { max-width: 100%; overflow-wrap: anywhere; }
.duxt-math-display { overflow-x: auto; }
.duxt-math-display > .katex-display { width: max-content; min-width: 100%; }
.duxt-math-error { text-decoration: underline wavy; white-space: pre-wrap; }
`;
