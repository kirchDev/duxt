import { JSDOM } from 'jsdom';
import { beforeAll, expect, it } from 'vitest';
import { themeCodes } from '../../../packages/duxt/app/lib/theme-presets';
import { adoptCode, codeTokens, type CreateCode } from '../app/create/code';
import { collectCode, prepareCode } from '../build/create-code';

const css = '@source "../app";\n\n.a { color: red }';
let code: CreateCode;

beforeAll(async () => {
  const blocks = new Map<string, string>();
  collectCode(
    [
      ['p', {}, 'text'],
      ['callout', {}, ['pre', { code: `${css}\n`, language: 'css' }]],
      ['package-managers', { command: 'add -D acme' }],
      ['pre', { code: 'plain' }],
      ['pre', { code: 'x', language: 'no-such-language' }]
    ],
    blocks
  );
  expect([...blocks.keys()]).toEqual([
    css,
    'pnpm add -D acme',
    'npm install -D acme',
    'yarn add -D acme',
    'bun add -D acme',
    'x'
  ]);
  code = await prepareCode(blocks);
});

it('covers every character of each block', () => {
  expect(Object.keys(code.blocks)).not.toContain('x');
  expect(Object.keys(code.blocks)).toHaveLength(5);
  for (const [text, runs] of Object.entries(code.blocks))
    expect(runs.reduce((sum, [length]) => sum + length, 0)).toBe(text.length);
});

it('has a colour of its own per preset and mode', () => {
  const seen = Object.keys(themeCodes).flatMap((preset) => {
    const { light, dark } = codeTokens(code, preset as 'github');
    expect(Object.keys(light)).toEqual(Object.keys(dark));
    return [JSON.stringify(light), JSON.stringify(dark)];
  });
  expect(new Set(seen).size).toBe(seen.length);
});

const document = (html: string) =>
  new JSDOM(`<pre><code>${html}</code></pre>`).window.document;

it('colours a block without changing its text, however it was cut', () => {
  const { body } = document(
    '<span class="line"><span>@source "../</span><span>app";\n</span></span>' +
      '<span class="line">\n</span><span class="line">.a { color: red }</span>'
  );
  const block = body.querySelector('code')!;
  expect(adoptCode(block, code)).toBe(true);
  expect(block.textContent).toBe(css);
  const drawn = [...block.querySelectorAll<HTMLElement>('span')]
    .filter(({ style }) => style.length)
    .flatMap((span) =>
      Array.from(span.textContent!, () =>
        span.style.getPropertyValue('--shiki-dark')
      )
    );
  expect(drawn).toEqual(
    code.blocks[css]!.flatMap(([length, colour]) =>
      Array.from({ length }, () => `var(--create-code-${colour})`)
    )
  );
});

it('leaves a block alone that was not prepared', () => {
  const { body } = document('<span>constructor</span>');
  expect(adoptCode(body.querySelector('code')!, code)).toBe(false);
  expect(body.querySelector('code')!.innerHTML).toBe(
    '<span>constructor</span>'
  );
});
