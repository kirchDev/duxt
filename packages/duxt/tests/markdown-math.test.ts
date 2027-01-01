import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it, vi } from 'vitest';
import duxtRemarkMath from '../build/math/remark-math';
import { renderMath } from '../build/math/render-math';

const require = createRequire(import.meta.url);
const content = createRequire(require.resolve('@nuxt/content'));
const { parseMarkdown } = await import(
  pathToFileURL(
    join(dirname(content.resolve('@nuxtjs/mdc')), 'runtime/index.js')
  ).href
);

it('adds nothing but syntax, as it vouches to the parser', () => {
  expect(duxtRemarkMath.textOnly).toBe(true);

  const parser = () => {};
  const processor = { data: () => ({}), parser };
  // What a plugin returns is a transformer, which may look at the file.
  const transformer: unknown = Reflect.apply(duxtRemarkMath, processor, []);
  expect(transformer).toBeUndefined();
  expect(processor.parser).toBe(parser);
});

it('keeps authored math in a heading label and uses the existing slug rules', async () => {
  const markdown = String.raw`## Ratio $\frac{numerator}{denominator}$`;
  const parsed = await parseMarkdown(markdown, {
    remark: { plugins: { 'duxt-math': { instance: duxtRemarkMath } } }
  });
  expect(parsed.toc.links[0]).toMatchObject({
    id: 'ratio-fracnumeratordenominator',
    text: String.raw`Ratio $\frac{numerator}{denominator}$`
  });
  expect(parsed.body.children[0].children).toContainEqual(
    expect.objectContaining({
      tag: 'span',
      children: [
        { type: 'text', value: String.raw`$\frac{numerator}{denominator}$` }
      ]
    })
  );
});

it('recognizes delimiter-only display fences and preserves escapes, currency and code', async () => {
  const markdown = [
    String.raw`Prices: $12, $20 and \$30. Code: ` + '`$code$`.',
    '',
    '$$',
    String.raw`\frac{a}{b}`,
    '+ c',
    '$$',
    '',
    '$$inline$$ and $unmatched',
    '',
    '```',
    '$fenced$',
    '```',
    '',
    '$$',
    'Unclosed display'
  ].join('\n');
  const parsed = await parseMarkdown(markdown, {
    remark: { plugins: { 'duxt-math': { instance: duxtRemarkMath } } }
  });
  const body = parsed.body.children;
  expect(body.map((node: { tag: string }) => node.tag)).toEqual([
    'p',
    'div',
    'p',
    'pre',
    'p'
  ]);
  expect(body[0].children).toContainEqual({
    type: 'text',
    value: 'Prices: $12, $20 and $30. Code: '
  });
  expect(body[1].children).toEqual([
    { type: 'text', value: '$$\n\\frac{a}{b}\n+ c\n$$' }
  ]);
  expect(body[2].children).toEqual([
    { type: 'text', value: '$$inline$$ and $unmatched' }
  ]);
});

it('stores one semantic fraction and keeps invalid math visible beside it', async () => {
  const source = String.raw`Read $\frac{numerator}{denominator}$ and $\unknownMathCommand{abc}$.`;
  const { fromHast } = await import(
    pathToFileURL(content.resolve('minimark/hast')).href
  );
  const parsed = await parseMarkdown(source, {
    remark: { plugins: { 'duxt-math': { instance: duxtRemarkMath } } }
  });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const body = renderMath(fromHast(parsed.body), 'formulas.md', '/math.css');
    const stored = JSON.stringify(body);
    expect(stored).toContain('["mfrac",');
    expect(stored).toContain(
      '["annotation",{"encoding":"application/x-tex"},' +
        JSON.stringify(String.raw`\frac{numerator}{denominator}`)
    );
    expect(stored).toContain('"aria-hidden":"true"');
    expect(stored).toContain(
      JSON.stringify(String.raw`$\unknownMathCommand{abc}$`)
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('formulas.md'));
  } finally {
    warn.mockRestore();
  }
});
