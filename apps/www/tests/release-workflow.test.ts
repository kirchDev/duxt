import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

interface Job {
  steps: {
    id?: string;
    run?: string;
    uses?: string;
    if?: string;
    background?: boolean;
    wait?: string;
    with?: { ref?: string };
  }[];
  strategy: { matrix: { revision: unknown; app: string[] } };
  if?: string;
  needs: string[];
  environment?: string;
  env?: Record<string, string>;
  permissions: Record<string, string>;
}

const { jobs } = parse(
  readFileSync(
    new URL('../../../.github/workflows/release.yml', import.meta.url),
    'utf8'
  )
) as { jobs: Record<string, Job> };

it.each(['release', 'prerelease'])(
  'gates %s publication on both consumers and every pack',
  (kind) => {
    const verify = jobs[`verify-${kind}`]!;
    const pack = jobs[`pack-${kind}`]!;
    const publish = jobs[`publish-${kind}`]!;
    expect(verify.if).toEqual(pack.if);
    expect(verify.strategy.matrix.app).toEqual(['www', 'demo']);
    expect(verify.strategy.matrix.revision).toEqual(
      kind === 'release'
        ? '${{ fromJSON(needs.plan.outputs.revisions) }}'
        : ['${{ github.sha }}']
    );
    expect(verify.steps[0]?.with?.ref).toBe('${{ matrix.revision }}');
    if (kind === 'release') {
      for (const job of [pack, publish, jobs['publish-duxt']!])
        expect(job.steps[0]?.with?.ref).toBe('${{ matrix.package.sha }}');
    }
    for (const job of [pack, verify]) {
      expect(job.permissions).toEqual({ contents: 'read' });
      expect(job.environment).toBeUndefined();
    }
    expect(publish.needs).toEqual(['plan', `pack-${kind}`, `verify-${kind}`]);
    expect(publish.if).toBe(
      kind === 'release' ? "needs.plan.outputs.companions != '[]'" : undefined
    );
    expect(publish.environment).toBe('npm');
    expect(publish.permissions['id-token']).toBe('write');
  }
);

it('runs the starter update after the stable duxt job only', () => {
  const duxt = jobs['publish-duxt']!;
  const starters = jobs['update-starters']!;
  expect(duxt.needs).toEqual(['plan', 'pack-release', 'verify-release']);
  expect(duxt.if).toContain(`needs.pack-release.result == 'success'`);
  expect(duxt.if).toContain(`needs.verify-release.result == 'success'`);
  expect(duxt.environment).toBe('npm');
  expect(duxt.steps).toEqual(jobs['publish-release']!.steps);
  const download = duxt.steps.find((step) =>
    step.uses?.startsWith('actions/download-artifact@')
  );
  expect(download?.if).toBe('${{ !matrix.package.available }}');
  expect(download?.background).toBeUndefined();
  expect(duxt.steps.some((step) => step.wait !== undefined)).toBe(false);
  expect(starters.needs).toEqual(['plan', 'publish-duxt']);
  expect(starters.if).toBeUndefined();
  expect(starters.permissions).toEqual({ contents: 'read' });
});

it('deduplicates peeled tags, keeps older retries and recovers unfinished starter updates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-release-'));
  try {
    const current = 'a'.repeat(40);
    const older = 'b'.repeat(40);
    const tag = 'c'.repeat(40);
    const later = 'd'.repeat(40);
    for (const name of ['duxt', 'peer', 'retry', 'done', 'next']) {
      const root = join(dir, 'packages', name);
      mkdirSync(root, { recursive: true });
      writeFileSync(
        join(root, 'package.json'),
        JSON.stringify({
          name: name === 'duxt' ? '@kirchdev/duxt' : '@test/' + name,
          version: '1.0.0'
        })
      );
    }
    const refs = [
      [current, 'duxt'],
      [tag, 'peer'],
      [older, 'retry'],
      [current, 'done']
    ].map(([sha, name]) => `${sha}\trefs/tags/${name}@v1.0.0`);
    refs.push(`${current}\trefs/tags/peer@v1.0.0^{}`);
    writeFileSync(
      join(dir, 'git'),
      `#!/bin/sh\ntest "$1" = ls-remote || exit 1\ncat <<'EOF'\n${refs.join('\n')}\nEOF\n`,
      { mode: 0o755 }
    );
    writeFileSync(
      join(dir, 'npm'),
      '#!/bin/sh\ncase "$2" in @test/done@1.0.0) echo 1.0.0;; @kirchdev/duxt@1.0.0) test "$CORE_AVAILABLE" = true && echo 1.0.0;; esac\n',
      { mode: 0o755 }
    );
    const output = join(dir, 'output');
    const script = jobs.plan!.steps.find((step) => step.id === 'plan')!.run!;
    const starter = join(dir, 'starters', 'default');
    mkdirSync(starter, { recursive: true });
    const setStarterRange = (range: string) => {
      writeFileSync(
        join(starter, 'package.json'),
        JSON.stringify({ dependencies: { '@kirchdev/duxt': range } })
      );
    };
    setStarterRange('^0.9.0');
    const plan = (
      releasePr: string,
      coreAvailable: boolean,
      head = current
    ) => {
      writeFileSync(output, '');
      execFileSync('bash', ['-ec', script], {
        cwd: dir,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          RELEASE_PR: releasePr,
          BEFORE: '',
          GITHUB_SHA: head,
          CORE_AVAILABLE: String(coreAvailable),
          GITHUB_OUTPUT: output
        }
      });
      return Object.fromEntries(
        readFileSync(output, 'utf8')
          .trim()
          .split('\n')
          .map((line) => [
            line.slice(0, line.indexOf('=')),
            JSON.parse(line.slice(line.indexOf('=') + 1))
          ])
      ) as {
        revisions: string[];
        stable: { sha: string; name: string }[];
        companions: { name: string }[];
        duxt: { sha: string; available: boolean }[];
        prerelease: unknown[];
      };
    };
    const data = plan('123', false);
    expect(data.revisions.sort()).toEqual([current, older]);
    expect(
      Object.fromEntries(data.stable.map((pkg) => [pkg.name, pkg.sha]))
    ).toEqual({
      '@kirchdev/duxt': current,
      '@test/peer': current,
      '@test/retry': older
    });
    expect(data.companions.map((pkg) => pkg.name)).toEqual([
      '@test/peer',
      '@test/retry'
    ]);
    expect(data.duxt).toMatchObject([{ sha: current, available: false }]);
    expect(data.prerelease).toEqual([]);

    const rerun = plan('123', true);
    expect(rerun.stable.map((pkg) => pkg.name)).not.toContain('@kirchdev/duxt');
    expect(rerun.duxt).toMatchObject([{ sha: current, available: true }]);

    // The release merge failed to publish. The later push publishes its tag,
    // then the starter update fails, leaving the old range in that push.
    const laterPush = plan('', false, later);
    expect(laterPush.stable).toContainEqual(
      expect.objectContaining({ name: '@kirchdev/duxt', sha: current })
    );
    expect(laterPush.duxt).toMatchObject([{ sha: current, available: false }]);
    const fullRerun = plan('', true, later);
    expect(fullRerun.stable.map((pkg) => pkg.name)).not.toContain(
      '@kirchdev/duxt'
    );
    expect(fullRerun.duxt).toMatchObject([{ sha: current, available: true }]);

    setStarterRange('^1.0.0');
    const unrelatedPush = plan('', true, later);
    expect(unrelatedPush.duxt).toEqual([]);
    expect(unrelatedPush.prerelease).toContainEqual(
      expect.objectContaining({ name: '@kirchdev/duxt' })
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
