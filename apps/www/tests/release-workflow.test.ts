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
  steps: { id?: string; run?: string; with?: { ref?: string } }[];
  strategy: { matrix: { revision: unknown; app: string[] } };
  if?: string;
  needs: string[];
  environment?: string;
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
      for (const job of [pack, publish])
        expect(job.steps[0]?.with?.ref).toBe('${{ matrix.package.sha }}');
    }
    for (const job of [pack, verify]) {
      expect(job.permissions).toEqual({ contents: 'read' });
      expect(job.environment).toBeUndefined();
    }
    expect(publish.needs).toEqual(['plan', `pack-${kind}`, `verify-${kind}`]);
    expect(publish.if).toBeUndefined();
    expect(publish.environment).toBe('npm');
    expect(publish.permissions['id-token']).toBe('write');
  }
);

it('deduplicates peeled tags, keeps older retries and excludes published and untagged packages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-release-'));
  try {
    const current = 'a'.repeat(40);
    const older = 'b'.repeat(40);
    const tag = 'c'.repeat(40);
    for (const name of ['core', 'peer', 'retry', 'done', 'next']) {
      const root = join(dir, 'packages', name);
      mkdirSync(root, { recursive: true });
      writeFileSync(
        join(root, 'package.json'),
        JSON.stringify({ name: '@test/' + name, version: '1.0.0' })
      );
    }
    const refs = [
      [current, 'core'],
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
      '#!/bin/sh\ntest "$2" = @test/done@1.0.0 && echo 1.0.0\n',
      { mode: 0o755 }
    );
    const output = join(dir, 'output');
    const script = jobs.plan!.steps.find((step) => step.id === 'plan')!.run!;
    execFileSync('bash', ['-ec', script], {
      cwd: dir,
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        RELEASE_PR: '123',
        BEFORE: '',
        GITHUB_OUTPUT: output
      }
    });
    const data = Object.fromEntries(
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
      prerelease: unknown[];
    };
    expect(data.revisions.sort()).toEqual([current, older]);
    expect(
      Object.fromEntries(data.stable.map((pkg) => [pkg.name, pkg.sha]))
    ).toEqual({
      '@test/core': current,
      '@test/peer': current,
      '@test/retry': older
    });
    expect(data.prerelease).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
