import type { Configuration } from 'lint-staged';

const config: Configuration = {
  '*.md': (filenames) => {
    // Markdown under docs/ and skills/duxt/ carries MDC. Oxfmt can rewrite
    // component props and closing delimiters into text that MDC cannot render.
    //
    // The same list `.oxfmtrc.json` ignores, and it has to be repeated here:
    // handed a file it ignores, oxfmt exits non-zero with "expected at least
    // one target file" and the hook fails on a file it was never going to
    // touch. CHANGELOG.md is the one that bites — bumpthis writes it,
    // and any package in this workspace may have one.
    const files = filenames.filter(
      (f) =>
        !/(?:^|\/)(README|AGENTS|CHANGELOG)\.md$/.test(f) &&
        !/(?:^|\/)docs\//.test(f) &&
        !/(?:^|\/)skills\/duxt\//.test(f) &&
        !/(?:^|\/)fixtures\/(?:interface-locales|chinese-original|chinese-translated)\/content\//.test(
          f
        ) &&
        !f.endsWith('fixtures/build-extension/page-types/terminal.md')
    );
    return files.length > 0 ? `pnpm exec oxfmt ${files.join(' ')}` : [];
  },
  '*.{json,jsonc,yml,yaml}': (filenames) => {
    const files = filenames.filter((f) => !f.includes('pnpm-lock.yaml'));
    return files.length > 0 ? `pnpm exec oxfmt ${files.join(' ')}` : [];
  },
  // `.vue` rides along with the scripts: oxlint and oxfmt both read an SFC,
  // and without it here the theme's components — nearly every file this repo
  // changes — passed the hook unchecked.
  '*.{js,ts,mjs,cjs,vue}': (filenames) => [
    `pnpm exec oxlint --fix --deny-warnings ${filenames.join(' ')}`,
    `pnpm exec oxfmt ${filenames.join(' ')}`
  ]
};

export default config;
