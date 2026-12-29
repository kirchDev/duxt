import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// Vite's Vue plugin wraps `setup` on the exported object to record which module
// a page rendered. A Markdown component that exports the object of its Vue
// counterpart makes every later page preload both modules.
it('no Markdown component exports the object of another component', () => {
  const packages = fileURLToPath(new URL('../..', import.meta.url));
  const files = globSync('*/app/components/content/Landing*.vue', {
    cwd: packages
  });
  expect(files.map((file) => basename(file))).toEqual(
    expect.arrayContaining([
      'LandingHero.vue',
      'LandingApi.vue',
      'LandingShowcaseGallery.vue'
    ])
  );
  const shared = files.filter((file) => {
    const source = readFileSync(`${packages}/${file}`, 'utf8');
    const exported = /^export default (\w+);/m.exec(source)?.[1];
    return (
      exported !== undefined &&
      new RegExp(`^import ${exported} from '[^']+\\.vue';`, 'm').test(source)
    );
  });
  expect(shared).toEqual([]);
});
