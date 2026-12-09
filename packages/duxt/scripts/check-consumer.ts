import { spawnSync } from 'node:child_process';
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
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Does a site build against the layer AS PUBLISHED (#179)?
 *
 * The workspace build of `apps/www` reads the layer from `packages/duxt`, where
 * the repository's own `tsconfig.json` maps `@duxt/*` — so a component whose
 * `defineProps<T>()` imports `T` through that alias builds here and fails in
 * every consumer, where Vue's SFC compiler resolves `T` through tsconfig and
 * nothing maps `@duxt`. 0.13.0 shipped exactly that.
 *
 * So this packs the layer (`pnpm pack`, the `files` allowlist and the pack hooks
 * included), unpacks the tarball as a real directory under the `node_modules`
 * of a minimal site outside the repository, and runs `nuxt build` there with
 * nothing but `extends: ['@kirchdev/duxt']`.
 *
 * THE DEPENDENCIES ARE LINKED, NOT INSTALLED. An install would re-resolve every
 * version from the registry, outside this workspace's lockfile and its
 * `minimumReleaseAge` — a check that could go red, or pull a day-old release,
 * for reasons that have nothing to do with the layer. The layer's dependencies
 * and peers are linked from the versions this workspace resolved, and the
 * packages the workspace hoists publicly (`publicHoistPattern`) the way a
 * consumer's own hoisting would provide them. Only the layer is the consumer's
 * copy, and the layer is what this checks.
 */
const layer = fileURLToPath(new URL('../', import.meta.url));
const workspace = join(layer, '../..');
const manifest = JSON.parse(
  readFileSync(join(layer, 'package.json'), 'utf8')
) as {
  name: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const root = mkdtempSync(join(tmpdir(), 'duxt-consumer-'));

// Never under a `.git` directory: nitropack and Vite exclude those paths, and
// the build would fail for that reason instead of this one (#87).
if (realpathSync(root).split(sep).includes('.git')) {
  throw new Error(
    `check:consumer: ${root} lies inside a .git directory; set TMPDIR elsewhere.`
  );
}

function run(command: string, args: string[], cwd: string) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    // Nothing of a dev server or a previous build may leak in.
    env: { ...process.env, NODE_ENV: 'production' }
  });
  if (result.status !== 0) {
    throw new Error(
      `check:consumer: \`${command} ${args.join(' ')}\` failed in ${cwd} ` +
        `(exit ${result.status ?? result.signal}).\n${result.stdout}\n${result.stderr}`
    );
  }
  return result.stdout;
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

try {
  // Packed from a copy: the pack hooks write README and LICENSE beside the
  // package, and pnpm runs them out of its `node_modules/.tmp`. A checkout
  // whose dependencies are mounted read-only allows neither.
  const copy = join(root, 'repository/packages/duxt');
  cpSync(layer, copy, {
    recursive: true,
    filter: (source) => source !== join(layer, 'node_modules')
  });
  for (const file of ['README.md', 'LICENSE'])
    copyFileSync(join(workspace, file), join(root, 'repository', file));

  const pack = join(root, 'pack');
  mkdirSync(pack);
  run('pnpm', ['pack', '--pack-destination', pack], copy);
  const [tarball] = readdirSync(pack).filter((file) => file.endsWith('.tgz'));
  if (!tarball)
    throw new Error('check:consumer: `pnpm pack` wrote no tarball.');

  const site = join(root, 'site');
  const installed = join(site, 'node_modules', ...manifest.name.split('/'));
  mkdirSync(installed, { recursive: true });
  run(
    'tar',
    ['-xzf', join(pack, tarball), '-C', installed, '--strip-components=1'],
    root
  );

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
  writeFileSync(
    join(site, 'nuxt.config.ts'),
    `export default defineNuxtConfig({ extends: [${JSON.stringify(manifest.name)}] });\n`
  );
  mkdirSync(join(site, 'docs'));
  writeFileSync(
    join(site, 'docs/index.md'),
    '---\ntitle: Consumer\n---\n\nA site that only extends the published layer.\n'
  );

  run(
    process.execPath,
    [join(site, 'node_modules/nuxt/bin/nuxt.mjs'), 'build'],
    site
  );

  if (!existsSync(join(site, '.output/server/index.mjs'))) {
    throw new Error(
      'check:consumer: `nuxt build` exited 0 but wrote no server.'
    );
  }

  // A core-only site that still configures the API reference fails, naming
  // the package — through either input Nuxt reads app config from (#129,
  // review rounds 1 and 2): the app.config file and `appConfig` in
  // nuxt.config.
  const nuxtConfig = (appConfig = '') =>
    `export default defineNuxtConfig({ extends: [${JSON.stringify(manifest.name)}]${appConfig} });\n`;
  for (const [input, write] of [
    [
      'app/app.config.ts',
      () => {
        mkdirSync(join(site, 'app'), { recursive: true });
        writeFileSync(
          join(site, 'app/app.config.ts'),
          "export default defineAppConfig({ duxt: { requestSamples: ['curl'] } });\n"
        );
      }
    ],
    [
      'appConfig in nuxt.config.ts',
      () => {
        rmSync(join(site, 'app'), { recursive: true, force: true });
        writeFileSync(
          join(site, 'nuxt.config.ts'),
          nuxtConfig(", appConfig: { duxt: { requestSamples: ['curl'] } }")
        );
      }
    ]
  ] as const) {
    write();
    const prepared = spawnSync(
      process.execPath,
      [join(site, 'node_modules/nuxt/bin/nuxt.mjs'), 'prepare'],
      {
        cwd: site,
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'production' }
      }
    );
    if (
      prepared.status === 0 ||
      !`${prepared.stdout}${prepared.stderr}`.includes(
        '@kirchdev/duxt-api-reference'
      )
    )
      throw new Error(
        `check:consumer: \`duxt.requestSamples\` set through ${input} on a ` +
          'site without @kirchdev/duxt-api-reference must fail prepare naming ' +
          `that package (exit ${prepared.status}).\n${prepared.stdout}\n${prepared.stderr}`
      );
  }

  console.log(
    `check:consumer: a site extending the packed ${manifest.name} (${tarball}) builds, ` +
      'and fails naming the API reference when it configures one without it.'
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
