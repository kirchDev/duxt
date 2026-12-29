import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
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
    name?: string;
    run?: string;
    uses?: string;
    if?: string;
    background?: boolean;
    wait?: string;
    with?: Record<string, string | boolean>;
  }[];
  strategy: { matrix: { revision: unknown; app: string[] } };
  if?: string;
  needs?: string | string[];
  environment?: string;
  env?: Record<string, string>;
  permissions: Record<string, string>;
  'timeout-minutes'?: number;
}

const startersDir = new URL('../../../starters/', import.meta.url);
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
    const list = kind === 'release' ? 'stable' : 'prerelease';
    expect(verify.if).toBe(
      `\${{ !cancelled() && needs.plan.result == 'success' && needs.plan.outputs.${list} != '' && needs.plan.outputs.${list} != '[]' }}`
    );
    expect(pack.if).toBe(verify.if);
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
    // !cancelled() drops the implicit success(), so every gate is spelled out.
    const companions =
      kind === 'release' ? " && needs.plan.outputs.companions != '[]'" : '';
    expect(publish.if).toBe(
      `\${{ !cancelled() && needs.plan.result == 'success' && needs.pack-${kind}.result == 'success' && needs.verify-${kind}.result == 'success'${companions} }}`
    );
    expect(publish.environment).toBe('npm');
    expect(publish.permissions['id-token']).toBe('write');
    const tag = kind === 'release' ? 'latest' : 'dev-main';
    const install = publish.steps.findIndex((step) =>
      step.uses?.startsWith('kirchDev/bumpthis@')
    );
    expect(install).toBeGreaterThanOrEqual(0);
    expect(publish.steps[install]?.with?.version).toMatch(
      /^bumpthis-v\d+\.\d+\.\d+$/
    );
    expect(publish.steps[install]?.with?.command).toBe('--version');
    const upload = publish.steps.findIndex((step) =>
      step.run?.includes(
        `bumpthis publish npm "$tarball" --tag ${tag} --provenance --write`
      )
    );
    expect(upload).toBeGreaterThan(install);
    expect(publish.steps[install]?.if).toBe(publish.steps[upload]?.if);
  }
);

it('keeps every job behind the skippable release job off the implicit success()', () => {
  // success(), written or implied, is false behind a skipped ancestor.
  const behind = new Set(['release']);
  for (const seen of behind)
    for (const [name, job] of Object.entries(jobs))
      if ([job.needs ?? []].flat().includes(seen)) behind.add(name);
  behind.delete('release');
  expect([...behind]).toEqual(
    expect.arrayContaining(['publish-prerelease', 'update-starters'])
  );
  for (const name of behind)
    expect(jobs[name]!.if, name).toContain('!cancelled()');
});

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
  expect(starters.if).toBe(
    "${{ !cancelled() && needs.publish-duxt.result == 'success' }}"
  );
  expect(starters['timeout-minutes']).toBe(65);
  expect(starters.permissions).toEqual({ contents: 'read' });
  const token = starters.steps.find((step) => step.id === 'app')!;
  expect(
    Object.fromEntries(
      Object.entries(token.with!).filter(([name]) =>
        name.startsWith('permission-')
      )
    )
  ).toEqual({
    'permission-contents': 'write',
    'permission-pull-requests': 'write',
    'permission-checks': 'read'
  });
});

it('keeps every starter on a caret range that bumpthis excludes', () => {
  const config = readFileSync(
    new URL('../../../bumpthis.toml', import.meta.url),
    'utf8'
  );
  expect(config).toMatch(
    /^\[dependency-updates\]\nexclude = \["starters\/\*\/package\.json"\]$/mu
  );
  const starters = readdirSync(startersDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  expect(starters).toContain('default');
  for (const name of starters) {
    const path = new URL(`${name}/package.json`, startersDir);
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    expect(manifest.dependencies['@kirchdev/duxt'], name).toMatch(
      /^\^\d+\.\d+\.\d+$/u
    );
  }
});

it.each([
  { availableAt: 0, elapsed: 0, status: 0 },
  { availableAt: 720, elapsed: 720, status: 0 },
  { availableAt: 901, elapsed: 900, status: 1 }
])(
  'polls npm until availability or the budget expires ($availableAt seconds)',
  ({ availableAt, elapsed, status }) => {
    const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-npm-'));
    try {
      const poll = jobs['update-starters']!.steps.find(
        (step) => step.name === 'Wait for npm to serve the stable version'
      )!.run!;
      const clock = join(dir, 'clock');
      writeFileSync(clock, '0\n');
      writeFileSync(
        join(dir, 'sleep'),
        '#!/bin/sh\necho "$(($(cat "$POLL_CLOCK") + $1))" > "$POLL_CLOCK"\n',
        { mode: 0o755 }
      );
      writeFileSync(
        join(dir, 'npm'),
        `#!/bin/bash
[[ "$*" == "view @kirchdev/duxt@0.28.0 version --registry=https://registry.npmjs.org --prefer-online --fetch-retries=0 --fetch-timeout=5000" ]] || exit 2
if (( $(cat "$POLL_CLOCK") < ${availableAt} )); then
  echo 0.27.1
else
  echo 0.28.0
fi
`,
        { mode: 0o755 }
      );

      const result = spawnSync('bash', ['-ec', poll], {
        cwd: dir,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          DUXT_VERSION: '0.28.0',
          POLL_CLOCK: clock
        },
        encoding: 'utf8',
        timeout: 5000
      });
      expect(result.status, result.stdout + result.stderr).toBe(status);
      expect(Number(readFileSync(clock, 'utf8'))).toBe(elapsed);
      if (status === 1) expect(result.stdout).toContain('Rerun this job.');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
);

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

interface StarterPull {
  number: number;
  state: 'open' | 'closed';
  base: { ref: 'main' };
  user: { login: string };
  head: { ref: string; sha: string; repo: { full_name: string } };
  merged_at?: string;
}

interface StarterCommit {
  branch: { repositoryNameWithOwner: string; branchName: string };
  expectedHeadOid: string;
  fileChanges: { additions: { path: string; contents: string }[] };
}

interface GitHubState {
  pulls: StarterPull[];
  commits: StarterCommit[];
  check: 'success' | 'failure';
  checkedHeads: string[];
  delayChecks?: boolean;
  rulesUnavailable?: boolean;
  advanceOnView?: string;
  advanceOnMerge?: string;
}

function starterFixture(dir: string) {
  const checkout = join(dir, 'checkout');
  const statePath = join(dir, 'github.json');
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
    git('commit', '--allow-empty', '-qm', message);
    return git('rev-parse', 'HEAD');
  };
  const setStarter = (
    name: string,
    range = '^0.27.1',
    description?: string
  ) => {
    const path = join(dir, 'starters', name);
    mkdirSync(path, { recursive: true });
    writeFileSync(
      join(path, 'package.json'),
      JSON.stringify({
        name,
        description,
        dependencies: { '@kirchdev/duxt': range }
      })
    );
  };
  git('init', '-q', '-b', 'main');
  mkdirSync(join(dir, 'packages/duxt'), { recursive: true });
  writeFileSync(
    join(dir, 'packages/duxt/package.json'),
    JSON.stringify({ name: '@kirchdev/duxt', version: '0.28.0' })
  );
  setStarter('default');
  const release = commit('Release duxt');
  git('tag', 'duxt@v0.28.0');
  git('clone', '-q', dir, checkout);
  mkdirSync(join(checkout, 'scripts'));
  for (const script of ['stale-starters.mjs', 'update-starters.sh']) {
    copyFileSync(new URL(script, scripts), join(checkout, 'scripts', script));
  }

  writeFileSync(join(dir, 'npm'), '#!/bin/sh\necho 0.28.0\n', {
    mode: 0o755
  });
  const readState = () =>
    JSON.parse(readFileSync(statePath, 'utf8')) as GitHubState;
  const writeState = (state: GitHubState) =>
    writeFileSync(statePath, JSON.stringify(state));
  writeState({ pulls: [], commits: [], check: 'success', checkedHeads: [] });

  const clock = join(dir, 'clock.sh');
  // Two polling sleeps would exhaust a shared 20-minute deadline.
  writeFileSync(clock, 'sleep() { SECONDS=$((SECONDS + 900)); }\n');

  writeFileSync(
    join(dir, 'gh'),
    String.raw`#!/usr/bin/env node
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const dir = process.env.FIXTURE_REPO;
const statePath = join(dir, 'github.json');
const state = JSON.parse(readFileSync(statePath, 'utf8'));
const git = (args, options = {}) => execFileSync('git', [
  '-c', 'user.name=Release fixture', '-c', 'user.email=fixture@example.com',
  '-c', 'commit.gpgsign=false', ...args
], { cwd: dir, encoding: 'utf8', ...options }).trim();
const reply = (result) => {
  writeFileSync(statePath, JSON.stringify(state));
  console.log(JSON.stringify(result));
};
const bot = 'kirchdev-release[bot]';
const [command, subcommand, ...args] = process.argv.slice(2);
const field = (name) => {
  const value = args.find((arg) => arg.startsWith(name + '='));
  assert.ok(value, name);
  return value.slice(name.length + 1);
};
const findPull = (number) => {
  const pull = state.pulls.find((pull) => pull.number === Number(number));
  assert.ok(pull, number);
  return pull;
};
const advanceMain = (event) => {
  if (state[event]) {
    git(['merge', '-q', '--ff-only', state[event]]);
    delete state[event];
  }
};
if (command === 'api' && subcommand === '--method') {
  const [method, endpoint] = args;
  if (method === 'GET' && endpoint.endsWith('/pulls')) {
    const refs = args.find((arg) => arg.startsWith('head='));
    reply([state.pulls.filter((pull) =>
      (!refs || refs === 'head=kirchDev:' + pull.head.ref) &&
      (field('state') === 'all' || pull.state === field('state'))
    ).reverse()]);
  } else if (method === 'POST' && endpoint.endsWith('/git/refs')) {
    const sha = field('sha');
    git(['update-ref', field('ref'), sha, '0'.repeat(40)]);
  } else if (method === 'POST' && endpoint.endsWith('/pulls')) {
    const ref = field('head');
    assert.equal(field('base'), 'main');
    const number = state.pulls.length + 1;
    const pull = {
      number, state: 'open', base: { ref: 'main' },
      html_url: 'https://example.test/' + number, user: { login: bot },
      head: { ref, sha: git(['rev-parse', 'refs/heads/' + ref]), repo: { full_name: 'kirchDev/duxt' } }
    };
    state.pulls.push(pull);
    reply(pull);
  } else if (method === 'PATCH' && /\/pulls\/\d+$/.test(endpoint)) {
    const pull = findPull(endpoint.split('/').pop());
    assert.equal(field('state'), 'closed');
    pull.state = 'closed';
    reply(pull);
  } else throw new Error('Unexpected endpoint: ' + endpoint);
} else if (command === 'api' && subcommand.endsWith('/rules/branches/main')) {
  if (state.rulesUnavailable) {
    console.error('gh: Resource not accessible by integration (HTTP 403)');
    process.exit(1);
  }
  reply([
    { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'CI / Gate' }] } },
    { type: 'code_scanning', parameters: { code_scanning_tools: [{ tool: 'CodeQL' }] } }
  ]);
} else if (command === 'api' && /\/pulls\/\d+$/.test(subcommand)) {
  advanceMain('advanceOnView');
  const pull = findPull(subcommand.split('/').pop());
  reply({ ...pull, merged: Boolean(pull.merged_at) });
} else if (command === 'api' && subcommand.endsWith('/check-runs?per_page=100')) {
  const sha = subcommand.split('/').at(-2);
  assert.equal(sha, state.pulls.find((pull) => pull.state === 'open').head.sha);
  assert.deepEqual(args, ['--paginate', '--slurp']);
  const firstPoll = !state.checkedHeads.includes(sha);
  state.checkedHeads.push(sha);
  const run = (name, conclusion) => ({ name, status: 'completed', conclusion, app: { id: 15368 } });
  if (state.rulesUnavailable && firstPoll) {
    // One finished check is visible while the other required check registers.
    reply([{ check_runs: [run('CI / Gate', 'success')] }]);
  } else {
    const firstPage = [run('CI / Gate', 'success')];
    if (!state.rulesUnavailable) firstPage.push(run('Optional job', 'failure'));
    const secondPage = state.delayChecks && firstPoll
      ? [] : [run('CodeQL / Gate', state.check)];
    reply([{ check_runs: firstPage }, { check_runs: secondPage }]);
  }
} else if (command === 'api' && subcommand.includes('/git/matching-refs/')) {
  const prefix = subcommand.split('/git/matching-refs/')[1];
  reply(git(['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads'])
    .split('\n').filter((line) => line.startsWith('refs/' + prefix)).map((line) => {
      const [ref, sha] = line.split(' ');
      return { ref, object: { sha } };
    }));
} else if (command === 'api' && subcommand.includes('/commits/')) {
  const sha = subcommand.split('/').pop();
  reply({
    parents: git(['show', '-s', '--format=%P', sha]).split(' ').map((sha) => ({ sha })),
    author: { login: bot },
    commit: { message: git(['show', '-s', '--format=%B', sha]), verification: { verified: true } }
  });
} else if (command === 'api' && subcommand === 'graphql') {
  const input = JSON.parse(readFileSync(0, 'utf8')).variables.input;
  const { branch, expectedHeadOid, fileChanges, message } = input;
  // GitHub rejects any field CommittableBranch does not define.
  assert.deepEqual(Object.keys(branch).sort(), ['branchName', 'repositoryNameWithOwner']);
  const ref = 'refs/heads/' + branch.branchName;
  assert.equal(git(['rev-parse', ref]), expectedHeadOid);
  const withIndex = (args) => git(args, {
    env: { ...process.env, GIT_INDEX_FILE: join(dir, 'bot-index') }
  });
  withIndex(['read-tree', expectedHeadOid]);
  for (const { path, contents } of fileChanges.additions) {
    const blob = git(['hash-object', '-w', '--stdin'], { input: Buffer.from(contents, 'base64') });
    withIndex(['update-index', '--add', '--cacheinfo', ['100644', blob, path].join(',')]);
  }
  const oid = git(['commit-tree', withIndex(['write-tree']), '-p', expectedHeadOid, '-m', message.headline]);
  git(['update-ref', ref, oid, expectedHeadOid]);
  state.commits.push(input);
  reply({ data: { createCommitOnBranch: { commit: { oid, signature: { isValid: true } } } } });
} else if (command === 'pr' && subcommand === 'merge') {
  const pull = findPull(args[0]);
  assert.equal(pull.state, 'open');
  assert.ok(args.includes('--merge'));
  assert.equal(args[args.indexOf('--match-head-commit') + 1], pull.head.sha);
  advanceMain('advanceOnMerge');
  git(['merge', '-q', '--no-ff', pull.head.sha]);
  pull.state = 'closed';
  pull.merged_at = '2026-01-01';
  reply({});
} else throw new Error('Unexpected command: ' + process.argv.slice(2).join(' '));
`,
    { mode: 0o755 }
  );

  const env = {
    ...process.env,
    PATH: `${dir}:${process.env.PATH}`,
    GITHUB_REPOSITORY: 'kirchDev/duxt',
    GITHUB_RUN_ID: '123',
    GITHUB_RUN_ATTEMPT: '1',
    DUXT_VERSION: '0.28.0',
    RELEASE_SHA: release,
    FIXTURE_REPO: dir
  };

  return {
    git,
    commit,
    release,
    setStarter,
    readState,
    writeState,
    plan() {
      execFileSync('git', ['pull', '--ff-only', '-q'], { cwd: checkout });
      const output = join(dir, 'output');
      const planner = jobs.plan!.steps.find((step) => step.id === 'plan')!.run!;
      execFileSync('bash', ['-ec', planner], {
        cwd: checkout,
        env: { ...env, BEFORE: release, RELEASE_PR: '', GITHUB_OUTPUT: output }
      });
      const planned = readFileSync(output, 'utf8')
        .split('\n')
        .find((line) => line.startsWith('duxt='));
      return JSON.parse(planned!.slice('duxt='.length));
    },
    runUpdater(attempt = '1') {
      return spawnSync('bash', ['scripts/update-starters.sh'], {
        cwd: checkout,
        env: { ...env, GITHUB_RUN_ATTEMPT: attempt, BASH_ENV: clock },
        encoding: 'utf8',
        timeout: 15_000
      });
    }
  };
}

it('reuses the signed starter PR after an unrelated main commit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-update-'));
  try {
    const fixture = starterFixture(dir);
    fixture.setStarter('default', '^0.28.0');
    fixture.setStarter('added');
    const base = fixture.commit('Add a stale starter after the release tag');
    expect(fixture.plan()).toMatchObject([
      { version: '0.28.0', sha: fixture.release, available: true }
    ]);

    fixture.writeState({ ...fixture.readState(), check: 'failure' });
    const first = fixture.runUpdater();
    expect(first.stderr).toContain('A required check failed');
    const pending = fixture.readState();
    expect(pending.commits[0]?.expectedHeadOid).toBe(base);
    expect(pending.pulls[0]?.state).toBe('open');

    fixture.commit('Unrelated empty commit');
    fixture.writeState({ ...pending, check: 'success' });
    const resumed = fixture.runUpdater('2');
    expect(resumed.status, resumed.stdout + resumed.stderr).toBe(0);
    const merged = fixture.readState();
    expect(merged.commits).toEqual(pending.commits);
    expect(merged.pulls).toMatchObject([
      { number: 1, merged_at: '2026-01-01' }
    ]);
    expect(
      JSON.parse(fixture.git('show', 'main:starters/added/package.json'))
    ).toMatchObject({ dependencies: { '@kirchdev/duxt': '^0.28.0' } });

    const done = fixture.runUpdater('3');
    expect(done.status, done.stdout + done.stderr).toBe(0);
    expect(done.stdout).toContain(
      'No starter ranges to update for duxt 0.28.0.'
    );
    expect(fixture.readState()).toEqual(merged);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20_000);

it('fails before relying on a partial set of checks when main rules are unreadable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-update-'));
  try {
    const fixture = starterFixture(dir);
    fixture.writeState({ ...fixture.readState(), rulesUnavailable: true });

    const result = fixture.runUpdater();
    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(result.stderr).toContain(
      "Could not read main's required checks for https://example.test/1"
    );
    expect(result.stderr).toContain('Rerun this job.');
    const state = fixture.readState();
    expect(state.checkedHeads).toEqual([]);
    expect(state.pulls).toMatchObject([{ number: 1, state: 'open' }]);
    expect(fixture.git('rev-parse', 'main')).toBe(fixture.release);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20_000);

it('opens a signed follow-up on rerun after a partial starter merge', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-update-'));
  try {
    const fixture = starterFixture(dir);
    fixture.git('checkout', '-qb', 'late');
    fixture.setStarter('added');
    const late = fixture.commit('Add another stale starter');
    fixture.git('checkout', '-q', 'main');
    fixture.writeState({
      ...fixture.readState(),
      advanceOnMerge: late,
      delayChecks: true
    });

    const first = fixture.runUpdater();
    expect(first.status, first.stdout + first.stderr).toBe(1);
    expect(first.stderr).toContain(
      'Starter ranges are still stale on main for duxt 0.28.0: ["starters/added/package.json"]. Rerun this job.'
    );
    const partial = fixture.readState();
    expect(partial.pulls).toMatchObject([
      { number: 1, merged_at: '2026-01-01' }
    ]);
    expect(partial.checkedHeads).toEqual(
      Array(2).fill(partial.pulls[0]!.head.sha)
    );
    const main = fixture.git('rev-parse', 'main');

    const resumed = fixture.runUpdater('2');
    expect(resumed.status, resumed.stdout + resumed.stderr).toBe(0);
    const complete = fixture.readState();
    expect(complete.pulls).toMatchObject([
      { number: 1, merged_at: '2026-01-01' },
      { number: 2, merged_at: '2026-01-01' }
    ]);
    const update = complete.commits[1]!;
    expect(update.expectedHeadOid).toBe(main);
    expect(update.branch.branchName).not.toBe(
      partial.commits[0]?.branch.branchName
    );
    expect(update.fileChanges.additions).toEqual([
      { path: 'starters/added/package.json', contents: expect.any(String) }
    ]);
    expect(
      JSON.parse(fixture.git('show', 'main:starters/added/package.json'))
    ).toMatchObject({ dependencies: { '@kirchdev/duxt': '^0.28.0' } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20_000);

it('rebuilds the pending starter PR when a manifest is edited during checks', () => {
  const dir = mkdtempSync(join(tmpdir(), 'duxt-starter-update-'));
  try {
    const fixture = starterFixture(dir);
    fixture.git('checkout', '-qb', 'late');
    fixture.setStarter('default', '^0.27.1', 'Keep this description');
    const late = fixture.commit('Edit the stale manifest');
    fixture.git('checkout', '-q', 'main');
    fixture.writeState({
      ...fixture.readState(),
      advanceOnView: late,
      delayChecks: true
    });

    const result = fixture.runUpdater();
    expect(result.status, result.stdout + result.stderr).toBe(0);
    const complete = fixture.readState();
    expect(complete.pulls).toMatchObject([
      { number: 1, state: 'closed' },
      { number: 2, merged_at: '2026-01-01' }
    ]);
    expect(complete.pulls[0]?.merged_at).toBeUndefined();
    expect(complete.checkedHeads).toEqual(
      complete.pulls.flatMap(({ head }) => [head.sha, head.sha])
    );
    expect(complete.commits[1]?.expectedHeadOid).toBe(late);
    expect(
      JSON.parse(fixture.git('show', 'main:starters/default/package.json'))
    ).toEqual({
      name: 'default',
      description: 'Keep this description',
      dependencies: { '@kirchdev/duxt': '^0.28.0' }
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20_000);
