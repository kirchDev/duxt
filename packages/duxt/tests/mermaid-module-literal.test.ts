import { expect, it } from 'vitest';
import { toModuleLiteral } from '../build/mermaid/serialize';

it('writes diagram sources as module literals that round-trip and cannot end a script', () => {
  const source =
    'graph TD\n  A["</script><script>alert(1)</script>"] --> B[`${x}`]\u2028C\u2029D \\ "q"';
  const pair = { light: `<svg>${source}</svg>`, dark: '<svg/>' };
  for (const value of [source, pair]) {
    const literal = toModuleLiteral(value);
    expect(literal).not.toMatch(/[<>/\u2028\u2029]/);
    expect(new Function(`return ${literal};`)()).toEqual(value);
  }
});
