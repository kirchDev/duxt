import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  prereleaseCore,
  prereleasePeerRange,
  requiredCoreExports
} from '../../../scripts/prerelease-peer.ts';

const STABLE = '>=0.15.0 <1';
const WITH_INTEGRATION = {
  '.': './nuxt.config.ts',
  './integration': './build/integration.ts'
};
const BEFORE_EXTRACTION = {
  '.': './nuxt.config.ts',
  './unstable': './build/unstable.ts'
};

/** A registry: `dev-main` and each version's exports, or a failing lookup. */
function registry(versions: Record<string, unknown>, devMain?: string) {
  const calls: string[] = [];
  const view = (spec: string, field: string) => {
    calls.push(`${spec} ${field}`);
    if (spec === '@kirchdev/duxt@dev-main') return devMain ?? '';
    const version = spec.slice('@kirchdev/duxt@'.length);
    return JSON.stringify(versions[version]);
  };
  return { view, calls };
}

describe('prereleaseCore', () => {
  it("takes this run's core from the checkout when the core is in the run", () => {
    const { view, calls } = registry({});
    expect(
      prereleaseCore({
        inRun: true,
        runVersion: '0.14.3-dev-main.102-abcdef0',
        runExports: WITH_INTEGRATION,
        view
      })
    ).toEqual({
      version: '0.14.3-dev-main.102-abcdef0',
      exports: WITH_INTEGRATION
    });
    expect(calls).toEqual([]);
  });

  // An adapter-only push publishes no core (#129, review round 2).
  it('takes the dev-main core and its exports on a companion-only push', () => {
    const { view } = registry(
      { '0.14.3-dev-main.101-1234567': WITH_INTEGRATION },
      '0.14.3-dev-main.101-1234567\n'
    );
    expect(
      prereleaseCore({
        inRun: false,
        runVersion: 'unused',
        runExports: {},
        view
      })
    ).toEqual({
      version: '0.14.3-dev-main.101-1234567',
      exports: WITH_INTEGRATION
    });
  });

  // A failed lookup is not "no core" (review round 3).
  it('lets a failed registry lookup fail', () => {
    expect(() =>
      prereleaseCore({
        inRun: false,
        runVersion: 'unused',
        runExports: {},
        view: () => {
          throw new Error('npm ERR! network ETIMEDOUT');
        }
      })
    ).toThrow(/ETIMEDOUT/);
  });
});

describe('prereleasePeerRange', () => {
  it('accepts a core that exports what the layer imports', () => {
    expect(
      prereleasePeerRange(
        STABLE,
        { version: '0.14.3-dev-main.101-1234567', exports: WITH_INTEGRATION },
        ['./integration']
      )
    ).toBe(`${STABLE} || >=0.14.3-dev-main.101-1234567 <1`);
  });

  // A pre-extraction prerelease satisfies semver and fails the first import
  // (review round 3).
  it('refuses a core missing an entry the layer imports', () => {
    expect(() =>
      prereleasePeerRange(
        STABLE,
        { version: '0.14.3-dev-main.90-0000000', exports: BEFORE_EXTRACTION },
        ['./integration']
      )
    ).toThrow(/does not export \.\/integration/);
  });

  it('refuses to publish when no core prerelease exists', () => {
    expect(() => prereleasePeerRange(STABLE, undefined, [])).toThrow(
      /no core prerelease/
    );
  });
});

describe('requiredCoreExports', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0))
      rmSync(root, { recursive: true, force: true });
  });

  it('reads the entries shipped files import, not tests or dependencies', () => {
    const root = mkdtempSync(join(tmpdir(), 'duxt-prerelease-peer-'));
    roots.push(root);
    for (const dir of ['build', 'app/components', 'tests', 'node_modules/x'])
      mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(
      join(root, 'module.ts'),
      "import { addRuntimeGrammars } from '@kirchdev/duxt/integration';"
    );
    writeFileSync(
      join(root, 'app/components/A.vue'),
      "<script setup>import x from '@kirchdev/duxt/sources-resolve'</script>"
    );
    writeFileSync(
      join(root, 'tests/a.test.ts'),
      "import '@kirchdev/duxt/test-only';"
    );
    writeFileSync(
      join(root, 'node_modules/x/a.js'),
      "require('@kirchdev/duxt/dep');"
    );
    expect(requiredCoreExports(root)).toEqual([
      './integration',
      './sources-resolve'
    ]);
  });

  it('finds what the API reference really imports', () => {
    expect(
      requiredCoreExports(
        new URL('../../../packages/duxt-api-reference', import.meta.url)
          .pathname
      )
    ).toContain('./integration');
  });
});

it('runs from the prerelease pack only, with the planned packages', () => {
  const workflow = parse(
    readFileSync(
      new URL('../../../.github/workflows/release.yml', import.meta.url),
      'utf8'
    )
  ) as {
    jobs: Record<
      string,
      { steps: { env?: Record<string, string>; run?: string }[] }
    >;
  };
  const step = workflow.jobs['pack-prerelease']!.steps.find((candidate) =>
    candidate.run?.includes('scripts/prerelease-peer.ts')
  );
  expect(step?.env?.PRERELEASE).toBe('${{ needs.plan.outputs.prerelease }}');
  expect(step?.run).not.toContain('|| true');
  expect(
    workflow.jobs['pack-release']!.steps.some((candidate) =>
      candidate.run?.includes('prerelease-peer')
    )
  ).toBe(false);
});
