import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { fixtureRoot } from '../../../scripts/ci-manifest.ts';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A site outside the repository that has the layer AS PUBLISHED (#179).
 *
 * The workspace build of `apps/www` reads the layer from `packages/duxt`, where
 * the repository's own `tsconfig.json` maps `@duxt/*` and every file is present
 * whatever the `files` allowlist says. So this packs the layer (`pnpm pack`, the
 * allowlist and the pack hooks included) and unpacks the tarball as a real
 * directory under the `node_modules` of an empty site.
 *
 * THE DEPENDENCIES ARE LINKED, NOT INSTALLED. An install would re-resolve every
 * version from the registry, outside this workspace's lockfile and its
 * `minimumReleaseAge` — a check that could go red, or pull a day-old release,
 * for reasons that have nothing to do with the layer. The layer's dependencies
 * and peers are linked from the versions this workspace resolved, and the
 * packages the workspace hoists publicly (`publicHoistPattern`) the way a
 * consumer's own hoisting would provide them. Only the layer is the consumer's
 * copy, and the layer is what a check on this site checks.
 */
const layer = fileURLToPath(new URL('../', import.meta.url));
const workspace = join(layer, '../..');
export interface ConsumerSite {
  /** The published name of the layer the site extends. */
  layer: string;
  /** The packed tarball's file name. */
  tarball: string;
  /** The site's directory: write its config and content here. */
  site: string;
  /** Run a command, failing with its output; returns stdout. */
  run(
    command: string,
    args: string[],
    cwd?: string,
    env?: NodeJS.ProcessEnv
  ): string;
  /** Run the site's own `nuxt` with production settings, without failing. */
  nuxt(
    args: string[],
    env?: NodeJS.ProcessEnv
  ): { status: number | null; output: string };
  /** Delete everything this staged. */
  remove(): void;
}

/** Link `name` into the site's `node_modules`, from where `from` resolves it. */
function link(site: string, name: string, from: string) {
  const target = join(from, name);
  const at = join(site, 'node_modules', name);
  if (!existsSync(target) || lstatSync(at, { throwIfNoEntry: false })) return;
  mkdirSync(dirname(at), { recursive: true });
  symlinkSync(realpathSync(target), at, 'junction');
}

/** Every package a directory of `node_modules` holds, scopes unfolded. */
function packagesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.')) return [];
    if (!name.startsWith('@')) return [name];
    return readdirSync(join(dir, name)).map((scoped) => `${name}/${scoped}`);
  });
}

/** `check` names the calling check in every failure, as `check:consumer`. */
export function stageConsumerSite(
  check: string,
  sourceWorkspace = workspace
): ConsumerSite {
  const sourceLayer = join(sourceWorkspace, 'packages/duxt');
  const manifest = JSON.parse(
    readFileSync(join(sourceLayer, 'package.json'), 'utf8')
  ) as {
    name: string;
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  const root =
    sourceWorkspace === workspace
      ? fixtureRoot('duxt-consumer')
      : mkdtempSync(join(tmpdir(), 'duxt-release-consumer-'));

  // Never under a `.git` directory: nitropack and Vite exclude those paths, and
  // the build would fail for that reason instead of this one (#87).
  if (realpathSync(root).split(sep).includes('.git')) {
    throw new Error(
      `${check}: ${root} lies inside a .git directory; set TMPDIR elsewhere.`
    );
  }

  // Nothing of a dev server or a previous build may leak in.
  const production = (env?: NodeJS.ProcessEnv) => ({
    ...process.env,
    ...env,
    NODE_ENV: 'production'
  });

  const run: ConsumerSite['run'] = (command, args, cwd = root, env) => {
    const result = spawnSync(command, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: production(env),
      maxBuffer: 256 * 1024 * 1024
    });
    if (result.status !== 0) {
      throw new Error(
        `${check}: \`${command} ${args.join(' ')}\` failed in ${cwd} ` +
          `(exit ${result.status ?? result.signal}).\n${result.stdout}\n${result.stderr}`
      );
    }
    return result.stdout;
  };

  try {
    // The pack hooks write beside the package and in node_modules/.tmp.
    const copy = join(root, 'repository/packages/duxt');
    cpSync(sourceLayer, copy, {
      recursive: true,
      filter: (source) => source !== join(sourceLayer, 'node_modules')
    });
    for (const file of ['README.md', 'LICENSE'])
      copyFileSync(join(sourceWorkspace, file), join(root, 'repository', file));

    const pack = join(root, 'pack');
    mkdirSync(pack);
    run('pnpm', ['pack', '--pack-destination', pack], copy);
    const [tarball] = readdirSync(pack).filter((file) => file.endsWith('.tgz'));
    if (!tarball) throw new Error(`${check}: \`pnpm pack\` wrote no tarball.`);

    const site = join(root, 'site');
    const installed = join(site, 'node_modules', ...manifest.name.split('/'));
    mkdirSync(installed, { recursive: true });
    run('tar', [
      '-xzf',
      join(pack, tarball),
      '-C',
      installed,
      '--strip-components=1'
    ]);

    const own = join(layer, 'node_modules');
    for (const name of [
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {})
    ]) {
      link(site, name, own);
    }
    for (const name of packagesIn(join(workspace, 'node_modules'))) {
      if (!name.startsWith('@kirchdev/'))
        link(site, name, join(workspace, 'node_modules'));
    }

    writeFileSync(
      join(site, 'package.json'),
      `${JSON.stringify({ name: 'duxt-consumer', private: true, type: 'module' }, null, 2)}\n`
    );

    const binary = join(site, 'node_modules/nuxt/bin/nuxt.mjs');
    // Give the fixture its own repository boundary even when TMPDIR is
    // inside another checkout.
    run('git', ['init', '--quiet'], site);

    return {
      layer: manifest.name,
      tarball,
      site,
      run,
      nuxt(args, env) {
        const result = spawnSync(process.execPath, [binary, ...args], {
          cwd: site,
          encoding: 'utf8',
          env: production(env),
          maxBuffer: 256 * 1024 * 1024
        });
        return {
          status: result.status,
          output: `${result.stdout}\n${result.stderr}`
        };
      },
      remove: () => rmSync(root, { recursive: true, force: true })
    };
  } catch (error) {
    rmSync(root, { recursive: true, force: true });
    throw error;
  }
}

/** Run `verify` against the server `nuxt build` wrote for `site`. */
export async function served(
  site: string,
  verify: (origin: string) => Promise<void>,
  env: NodeJS.ProcessEnv = {}
) {
  const child = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: site,
    env: {
      ...process.env,
      ...env,
      NODE_ENV: 'production',
      NITRO_HOST: '127.0.0.1',
      NITRO_PORT: '0',
      NITRO_UNIX_SOCKET: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const closed = once(child, 'close');
  let log = '';
  let stdout = '';
  const origin = new Promise<string>((resolve) => {
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk;
      const match = /^Listening on (http:\/\/127\.0\.0\.1:\d+)$/m.exec(stdout);
      if (match) resolve(match[1]);
    });
  });
  child.stderr.on('data', (chunk: Buffer) => (log += chunk));
  const timeout = setTimeout(() => child.kill('SIGKILL'), 30_000);
  const stopped = closed.then(([code, signal]) => {
    throw new Error(
      `consumer server stopped (${code ?? signal})\n${stdout}\n${log}`
    );
  });
  try {
    const url = await Promise.race([origin, stopped]);
    clearTimeout(timeout);
    await Promise.race([verify(url), stopped]);
  } finally {
    clearTimeout(timeout);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}
