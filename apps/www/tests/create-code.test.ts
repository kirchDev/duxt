import { JSDOM } from 'jsdom';
import { beforeAll, expect, it } from 'vitest';
import { themeCodes } from '../../../packages/duxt/app/lib/theme-presets';
import {
  adoptCode,
  codeKey,
  codeTokens,
  type CreateCode
} from '../app/create/code';
import {
  type CodeBlocks,
  collectCode,
  prepareCode
} from '../build/create-code';

const css = '@source "../app";\n\n.a { color: red }';
let code: CreateCode;

beforeAll(async () => {
  const blocks: CodeBlocks = new Map();
  collectCode(
    [
      ['p', {}, 'text'],
      ['callout', {}, ['pre', { code: `${css}\n`, language: 'css' }]],
      ['pre', { code: css, language: 'ts' }],
      ['package-managers', { command: 'add -D acme' }],
      ['pre', { code: 'plain' }],
      ['pre', { code: 'x', language: 'no-such-language' }]
    ],
    blocks
  );
  expect([...blocks.values()]).toEqual([
    { language: 'css', code: css },
    { language: 'ts', code: css },
    { language: 'bash', code: 'pnpm add -D acme' },
    { language: 'bash', code: 'npm install -D acme' },
    { language: 'bash', code: 'yarn add -D acme' },
    { language: 'bash', code: 'bun add -D acme' },
    { language: 'no-such-language', code: 'x' }
  ]);
  code = await prepareCode(blocks);
});

it('covers every character of each block', () => {
  expect(Object.keys(code.blocks)).not.toContain(
    codeKey('no-such-language', 'x')
  );
  expect(Object.keys(code.blocks)).toHaveLength(6);
  for (const [key, runs] of Object.entries(code.blocks))
    expect(runs.reduce((sum, [length]) => sum + length, 0)).toBe(
      key.slice(key.indexOf('\n') + 1).length
    );
});

it('has a colour of its own per preset and mode', () => {
  const seen = Object.keys(themeCodes).flatMap((preset) => {
    const { light, dark } = codeTokens(code, preset as 'github');
    expect(Object.keys(light)).toEqual(Object.keys(dark));
    return [JSON.stringify(light), JSON.stringify(dark)];
  });
  expect(new Set(seen).size).toBe(seen.length);
});

const document = (html: string, language = '') =>
  new JSDOM(`<pre class="${language} shiki"><code>${html}</code></pre>`).window
    .document;

/** The variable of each character. */
const drawn = (block: Element) =>
  [...block.querySelectorAll<HTMLElement>('span')]
    .filter(({ style }) => style.length)
    .flatMap((span) =>
      Array.from(span.textContent!, () =>
        span.style.getPropertyValue('--shiki-dark')
      )
    );
const prepared = (language: string, text: string) =>
  code.blocks[codeKey(language, text)]!.flatMap(([length, colour]) =>
    Array.from({ length }, () => `var(--create-code-${colour})`)
  );

it('colours a block without changing its text, however it was cut', () => {
  const { body } = document(
    '<span class="line"><span>@source "../</span><span>app";\n</span></span>' +
      '<span class="line">\n</span><span class="line">.a { color: red }</span>',
    'language-css'
  );
  const block = body.querySelector('code')!;
  expect(adoptCode(block, code)).toBe(true);
  expect(block.textContent).toBe(css);
  expect(drawn(block)).toEqual(prepared('css', css));
});

it('colours the same text by the language of its block', () => {
  expect(prepared('ts', css)).not.toEqual(prepared('css', css));
  const block = document(css, 'language-ts').querySelector('code')!;
  expect(adoptCode(block, code)).toBe(true);
  expect(drawn(block)).toEqual(prepared('ts', css));
});

it('takes a block without a language for a command', () => {
  const block = document('pnpm add -D acme').querySelector('code')!;
  expect(adoptCode(block, code)).toBe(true);
  expect(drawn(block)).toEqual(prepared('bash', 'pnpm add -D acme'));
});

it('leaves a block alone that was not prepared', () => {
  const { body } = document('<span>constructor</span>');
  expect(adoptCode(body.querySelector('code')!, code)).toBe(false);
  expect(body.querySelector('code')!.innerHTML).toBe(
    '<span>constructor</span>'
  );
});
