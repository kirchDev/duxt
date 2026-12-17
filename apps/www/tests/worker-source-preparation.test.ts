import type { Nuxt } from 'nuxt/schema';
import { expect, it } from 'vitest';
import { prepareBuildSources } from '../scripts/worker-build-id.ts';

const url = 'https://github.com/kirchDev/duxt';
const release = { url, tag: 'duxt@v0.15.0' };

function sources(...repositories: object[]) {
  const sources = repositories.map((repository, index) => ({
    repository,
    cwd: '',
    calls: 0,
    async prepare(
      this: { cwd: string; calls: number },
      { rootDir }: { rootDir: string }
    ) {
      this.calls++;
      this.cwd = rootDir + '/' + index;
    }
  }));
  const collections = sources.map((source) => ({ source: [source] }));
  const template = {
    filename: 'content/manifest.ts',
    options: { manifest: { collections } }
  };
  prepareBuildSources({
    options: { build: { templates: [template] } }
  } as unknown as Nuxt);
  return sources;
}

it('shares a prepared tag across locales only within the same root and build', async () => {
  for (let build = 0; build < 2; build++) {
    const [first, second, otherRoot] = sources(
      release,
      { ...release },
      release
    );
    await first!.prepare({ rootDir: 'one' });
    await second!.prepare({ rootDir: 'one' });
    await otherRoot!.prepare({ rootDir: 'two' });
    expect([first!.calls, second!.calls, otherRoot!.calls]).toEqual([1, 0, 1]);
    expect([first!.cwd, second!.cwd, otherRoot!.cwd]).toEqual([
      'one/0',
      'one/0',
      'two/2'
    ]);
  }
});

it('prepares different tags, mutable branches and authenticated sources independently', async () => {
  const branch = { url, branch: 'main' };
  const entries = sources(
    release,
    { url, tag: 'v0.5.0' },
    branch,
    branch,
    { ...release, auth: { token: 'test' } },
    { ...release, url: 'https://example.org/repo' }
  );
  for (const [index, source] of entries.entries()) {
    await source.prepare({ rootDir: 'one' });
    expect(source.cwd).toBe('one/' + index);
  }
});
