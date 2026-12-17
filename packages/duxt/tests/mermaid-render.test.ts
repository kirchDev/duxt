import { afterEach, expect, it, vi } from 'vitest';
import { mermaidInstance } from '../app/utils/mermaid-svg';
const renderer = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: renderer }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.resetModules();
});
it('serialises global theme configuration with rendering and recovers after failure', async () => {
  vi.stubGlobal('document', { getElementById: () => null });
  const { renderDuxtMermaid } = await import('../app/utils/mermaid-render');
  let finish!: (value: { svg: string }) => void;
  renderer.render
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    )
    .mockRejectedValueOnce(new Error('Invalid source'))
    .mockResolvedValueOnce({ svg: '<svg id="third"/>' });
  const source = 'graph TD; A-->B';
  const first = renderDuxtMermaid(source, false);
  expect(renderDuxtMermaid(source, false)).toBe(first);
  await vi.waitFor(() => expect(renderer.render).toHaveBeenCalledOnce());
  const second = renderDuxtMermaid('invalid', true);
  const third = renderDuxtMermaid(source, true);
  expect(renderer.initialize).toHaveBeenCalledOnce();
  finish({ svg: '<svg id="first"/>' });
  await first;
  await expect(renderDuxtMermaid(source, false)).resolves.toContain('first');
  await expect(second).rejects.toThrow('Invalid source');
  await expect(third).resolves.toContain('third');
  expect(
    renderer.initialize.mock.calls.map(([options]) => options.theme)
  ).toEqual(['default', 'dark', 'dark']);
  expect(
    renderer.initialize.mock.calls.every(
      ([options]) => options.securityLevel === 'strict'
    )
  ).toBe(true);
});

it('gives each copy of an SVG its own fragment and accessibility references', () => {
  const svg =
    '<svg id="duxt-mermaid-template" aria-labelledby="heading"><title id="heading">Timeline</title><marker id="arrowhead"/><path marker-end="url(#arrowhead)"/><use href="#arrowhead"/></svg>';
  const copies = [
    mermaidInstance(svg, 'first'),
    mermaidInstance(svg, 'second')
  ];
  for (const [index, name] of ['first', 'second'].entries()) {
    expect(copies[index]).toContain(
      `id="${name}" aria-labelledby="${name}-heading"`
    );
    expect(copies[index]).toContain(`id="${name}-heading"`);
    expect(copies[index]).toContain(`id="${name}-arrowhead"`);
    expect(copies[index]).toContain(`url(#${name}-arrowhead)`);
    expect(copies[index]).toContain(`href="#${name}-arrowhead"`);
  }
});
