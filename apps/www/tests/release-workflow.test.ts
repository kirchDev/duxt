import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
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

const scripts = new URL('../../../scripts/', import.meta.url);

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
      `#!/bin/sh
case "$1" in
  ls-remote) cat <<'EOF'
${refs.join('\n')}
EOF
    ;;
  ls-tree) printf 'starters/default/package.json\\000';;
  show) cat starters/default/package.json;;
  *) exit 1;;
esac
`,
      { mode: 0o755 }
    );
    writeFileSync(
      join(dir, 'npm'),
      '#!/bin/sh\ncase "$2" in @test/done@1.0.0) echo 1.0.0;; @kirchdev/duxt@1.0.0) test "$CORE_AVAILABLE" = true && echo 1.0.0;; esac\n',
      { mode: 0o755 }
    );
    mkdirSync(join(dir, 'scripts'));
    copyFileSync(
      new URL('stale-starters.mjs', scripts),
      join(dir, 'scripts/stale-starters.mjs')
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

it('reconciles a stale starter added on main after the release tag', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-update-'));
  const checkout = join(dir, 'checkout');
  try {
    const git = (...args: string[]) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=Release fixture',
          '-c',
          'user.email=fixture@example.com',
          '-c',
          'commit.gpgsign=false',
          '-c',
          'tag.gpgSign=false',
          ...args
        ],
        { cwd: dir, encoding: 'utf8' }
      ).trim();
    const commit = (message: string) => {
      git('add', 'packages', 'starters');
      git('commit', '-qm', message);
      return git('rev-parse', 'HEAD');
    };
    git('init', '-q', '-b', 'main');
    mkdirSync(join(dir, 'packages/duxt'), { recursive: true });
    writeFileSync(
      join(dir, 'packages/duxt/package.json'),
      JSON.stringify({ name: '@kirchdev/duxt', version: '0.28.0' })
    );
    const setStarter = (name: string, range: string) => {
      const path = join(dir, 'starters', name);
      mkdirSync(path, { recursive: true });
      writeFileSync(
        join(path, 'package.json'),
        JSON.stringify({ name, dependencies: { '@kirchdev/duxt': range } })
      );
    };
    setStarter('default', '^0.27.1');
    const release = commit('Release duxt');
    git('tag', 'duxt@v0.28.0');
    setStarter('default', '^0.28.0');
    commit('Update the default starter');
    setStarter('added', '^0.27.1');
    const main = commit('Add a second starter');
    git('clone', '-q', dir, checkout);
    mkdirSync(join(checkout, 'scripts'));
    for (const script of ['stale-starters.mjs', 'update-starters.sh']) {
      copyFileSync(new URL(script, scripts), join(checkout, 'scripts', script));
    }
    writeFileSync(join(dir, 'npm'), '#!/bin/sh\necho 0.28.0\n', {
      mode: 0o755
    });

    const ref = join(dir, 'ref');
    const request = join(dir, 'request');
    const output = join(dir, 'output');
    const env = {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_REPOSITORY: 'kirchDev/duxt',
      GITHUB_OUTPUT: output,
      DUXT_VERSION: '0.28.0',
      RELEASE_SHA: release,
      FIXTURE_REF: ref,
      FIXTURE_REQUEST: request
    };

    const planner = jobs.plan!.steps.find((step) => step.id === 'plan')!.run!;
    execFileSync('bash', ['-ec', planner], {
      cwd: checkout,
      env: { ...env, BEFORE: release, RELEASE_PR: '' }
    });
    const planned = readFileSync(output, 'utf8')
      .split('\n')
      .find((line) => line.startsWith('duxt='));
    expect(JSON.parse(planned!.slice('duxt='.length))).toMatchObject([
      { version: '0.28.0', sha: release, available: true }
    ]);

    const runUpdater = () =>
      spawnSync('bash', ['scripts/update-starters.sh'], {
        cwd: checkout,
        env,
        encoding: 'utf8'
      });
    const gh = join(dir, 'gh');
    writeFileSync(
      gh,
      `#!/bin/sh
case "$*" in
  "api --method GET "*) echo '[[]]';;
  "api "*"/matching-refs/"*) echo '[]';;
  "api --method POST "*"/git/refs "*)
    printf '%s\\n' "${'$'}{8#sha=}" > "$FIXTURE_REF"
    cat "$FIXTURE_REF"
    ;;
  "api graphql --input -")
    cat > "$FIXTURE_REQUEST"
    echo '{"data":{"createCommitOnBranch":{"commit":{"oid":"fixture-head","signature":{"isValid":true}}}}}'
    ;;
  "api --method POST "*"/pulls "*) echo '{"number":42,"html_url":"https://example.test/42"}';;
  "api "*"/rules/branches/main") echo '[]';;
  "pr view "*) echo '{"headRefOid":"fixture-head","state":"OPEN","statusCheckRollup":[{"name":"CodeQL / Gate","conclusion":"SUCCESS"}]}';;
  "pr merge "*) exit 0;;
  *) exit 1;;
esac
`,
      { mode: 0o755 }
    );

    // Even when GitHub reports a successful merge, main must contain the update.
    const result = runUpdater();
    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(result.stderr).toContain(
      'Starter ranges are still stale on main for duxt 0.28.0: ["starters/added/package.json"]'
    );
    expect(readFileSync(ref, 'utf8').trim()).toBe(main);
    const input = JSON.parse(readFileSync(request, 'utf8')).variables.input;
    expect(input.expectedHeadOid).toBe(main);
    expect(input.fileChanges.additions).toEqual([
      { path: 'starters/added/package.json', contents: expect.any(String) }
    ]);
    const [{ contents }] = input.fileChanges.additions;
    expect(
      JSON.parse(Buffer.from(contents, 'base64').toString('utf8'))
    ).toEqual({
      name: 'added',
      dependencies: { '@kirchdev/duxt': '^0.28.0' }
    });

    // A rerun can find the old PR already merged while main still needs work.
    writeFileSync(
      gh,
      `#!/bin/sh
test "$1 $2 $3" = "api --method GET" || exit 1
echo '[[{"number":42,"state":"closed","merged_at":"2026-01-01","html_url":"https://example.test/42"}]]'
`
    );
    const merged = runUpdater();
    expect(merged.status, merged.stdout + merged.stderr).toBe(1);
    expect(merged.stderr).toContain('["starters/added/package.json"]');

    setStarter('added', '^0.28.0');
    commit('Finish the starter update');
    const done = runUpdater();
    expect(done.status, done.stdout + done.stderr).toBe(0);
    expect(done.stdout).toContain(
      'No starter ranges to update for duxt 0.28.0.'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
