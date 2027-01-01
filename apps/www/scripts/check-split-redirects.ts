import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cli = join(repo, 'packages/duxt/bin/duxt.mjs');
const root = mkdtempSync(
  join(
    process.env.TMPDIR || process.env.RUNNER_TEMP || tmpdir(),
    'duxt-split-redirects-'
  )
);
const site = join(root, 'site');
const discoverySite = join(root, 'discovery-site');
const plan = join(root, 'plan');
const shards = join(root, 'shards');
const output = join(root, 'output');

async function prerender(
  cwd: string,
  args: string[],
  discoverUnplanned = false
) {
  const child = spawn(process.execPath, [cli, 'prerender', ...args], {
    cwd,
    env: {
      ...process.env,
      TMPDIR: process.env.TMPDIR || root,
      DUXT_SPLIT_FIXTURE_REPO: repo,
      CI_SPLIT_REDIRECT_DISCOVERY: discoverUnplanned ? '1' : '0',
      NITRO_PRESET: 'cloudflare-module',
      NUXT_TELEMETRY_DISABLED: '1'
    },
    stdio: discoverUnplanned ? ['ignore', 'ignore', 'pipe'] : 'inherit'
  });
  let stderr = '';
  child.stderr?.setEncoding('utf8').on('data', (text: string) => {
    stderr += text;
  });
  const status = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  if (discoverUnplanned) {
    assert.equal(status, 1, stderr);
    const diagnostic =
      /Prerender discovered routes outside the inventory: \/probe\/unplanned\.json\./.exec(
        stderr
      );
    assert.ok(diagnostic, stderr);
    console.log(diagnostic[0]);
  } else {
    assert.equal(status, 0, `Split prerender ${args[0]} failed`);
  }
}

/** Status and target the built Worker answers each path with, without a server. */
async function askWorker(entry: string, paths: string[]) {
  const { stdout } = await promisify(execFile)(process.execPath, [
    '--input-type=module',
    '--eval',
    `
      import { registerHooks } from 'node:module';
      const workers = 'export const env = {}, exports = {}; export class DurableObject {} export class RpcTarget {}';
      registerHooks({
        resolve: (specifier, context, next) =>
          specifier === 'cloudflare:workers'
            ? { url: 'data:text/javascript,' + workers, shortCircuit: true }
            : next(specifier, context)
      });
      const [entry, ...paths] = process.argv.slice(1);
      const { default: worker } = await import(entry);
      const answers = [];
      for (const path of paths) {
        const response = await worker.fetch(
          new Request('https://example.test' + path),
          {},
          { waitUntil() {}, passThroughOnException() {} }
        );
        answers.push(response.status + ' ' + response.headers.get('location'));
      }
      console.log(JSON.stringify(answers));
      process.exit();
    `,
    entry,
    ...paths
  ]);
  return JSON.parse(stdout) as string[];
}

try {
  for (const cwd of [site, discoverySite]) {
    cpSync(join(repo, 'apps/fixtures/unreleased-pages'), cwd, {
      recursive: true
    });
    symlinkSync(join(repo, 'apps/www/node_modules'), join(cwd, 'node_modules'));
  }
  mkdirSync(shards);
  await prerender(site, ['inventory', '--plan', plan, '--parts', '1']);
  assert.equal(
    JSON.parse(readFileSync(join(plan, 'plan.json'), 'utf8')).preset,
    'cloudflare-module'
  );
  await prerender(site, [
    'render',
    '--plan',
    plan,
    '--shard',
    '1/1',
    '--output',
    join(shards, '1')
  ]);

  const rejected = join(root, 'unplanned');
  const results = await Promise.allSettled([
    prerender(site, [
      'assemble',
      '--plan',
      plan,
      '--shards',
      shards,
      '--output',
      output
    ]),
    prerender(
      discoverySite,
      ['render', '--plan', plan, '--shard', '1/1', '--output', rejected],
      true
    )
  ]);
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason;
  }
  assert.ok(!existsSync(rejected), 'An incomplete shard must leave no output');

  const publicDir = join(output, 'public');
  const prefixes = [
    '',
    '/en-US',
    '/de-DE',
    '/es-ES',
    '/fr-FR',
    '/pt-PT',
    '/pt-BR'
  ];
  for (const prefix of prefixes) {
    const destination = join(publicDir, `${prefix}/main/coming-soon`);
    assert.match(
      readFileSync(join(destination, 'index.html'), 'utf8'),
      /Available in the upcoming edition\./
    );
    const payload: unknown = JSON.parse(
      readFileSync(join(destination, '_payload.json'), 'utf8')
    );
    assert.ok(
      Array.isArray(payload),
      `Missing Nuxt payload at ${prefix}/main/coming-soon`
    );
    const source = join(publicDir, `${prefix}/coming-soon`);
    assert.ok(
      !existsSync(source) && !existsSync(`${source}.html`),
      `Unexpected asset at ${prefix}/coming-soon`
    );
  }
  const server = join(output, 'server');
  assert.deepEqual(
    await askWorker(
      join(server, 'index.mjs'),
      prefixes.flatMap((prefix) => [
        `${prefix}/coming-soon`,
        `${prefix}/old-guide`
      ])
    ),
    prefixes.flatMap((prefix) => [
      `302 ${prefix}/main/coming-soon`,
      `301 ${prefix}/guide`
    ])
  );
  assert.ok(
    readdirSync(server, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.mjs'))
      .some((file) =>
        readFileSync(join(server, file), 'utf8')
          .replaceAll('\\', '')
          .includes('"/de-de/old-guide":"/de-DE/guide"')
      ),
    'A permanent redirect must be in the table of the Worker, not in the runtime config it copies for each request'
  );
  console.log(
    'Split Workers output includes the upcoming HTML and payload in every locale, and its Worker answers the redirects.'
  );
} finally {
  rmSync(root, { force: true, recursive: true });
}
