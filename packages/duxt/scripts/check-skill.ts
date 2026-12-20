import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { browserPath, launchBrowser } from '../build/browser.ts';
import { stageConsumerSite } from './consumer-site.ts';
import { checkSkillComponents, readSkillArtifact } from './skill-artifact.ts';

const workspace = fileURLToPath(new URL('../../../', import.meta.url));
const ref = process.argv[2] ?? 'HEAD';
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: workspace, encoding: 'utf8' }).trim();

function write(root: string, path: string, content: string) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function example(files: Map<string, string>, name: string) {
  const path = `examples/${name}.md`;
  const source = files.get(path);
  assert.ok(source, `missing ${path}`);
  const pages = new Map<string, string>();
  for (const node of fromMarkdown(source).children) {
    if (node.type !== 'code' || !['md', 'mdc'].includes(node.lang ?? ''))
      continue;
    const target = /^\[(docs\/(?:[\w.-]+\/)*[\w.-]+\.md)\]$/.exec(
      node.meta ?? ''
    )?.[1];
    assert.ok(
      target &&
        !target.split('/').some((part) => part === '..' || part === '.'),
      `${path}: expected a Markdown fence with a docs/ destination`
    );
    assert.ok(!pages.has(target), `${path}: duplicate example ${target}`);
    pages.set(target, node.value + '\n');
  }
  assert.ok(pages.size, `${path}: missing example pages`);
  return pages;
}

const env = {
  NUXT_TELEMETRY_DISABLED: '1',
  NUXT_SITE_URL: 'https://skill-consumer.example',
  NUXT_PUBLIC_I18N_BASE_URL: 'https://skill-consumer.example'
};

async function served(site: string, verify: (origin: string) => Promise<void>) {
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

async function page(
  origin: string,
  url: string,
  verify: (doc: Document) => void
) {
  const response = await fetch(origin + url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000)
  });
  assert.equal(response.status, 200, `${url}: expected a served page`);
  const { window } = new JSDOM(await response.text());
  try {
    verify(window.document);
  } finally {
    window.close();
  }
}

function headings(doc: Document, title: string) {
  assert.deepEqual(
    Array.from(doc.querySelectorAll('h1'), (h) => h.textContent?.trim()),
    [title],
    `expected one H1, "${title}"`
  );
}

function link(doc: Document, href: string, text?: string, scope = '') {
  const links = Array.from(doc.querySelectorAll(`${scope} a[href]`));
  assert.ok(
    links.some(
      (a) =>
        a.getAttribute('href') === href &&
        (!text || a.textContent?.trim() === text)
    ),
    `missing ${scope ? scope + ' ' : ''}link to ${href}${text ? ' (' + text + ')' : ''}`
  );
}

async function verifyMinimal(origin: string) {
  await page(origin, '/guides/check-service', (doc) => {
    headings(doc, 'Check the service');
    assert.equal(
      doc
        .querySelector('main h2#run-the-status-command')
        ?.textContent?.trim()
        .replace(/^#\s*/, ''),
      'Run the status command'
    );
    const paths = Array.from(
      doc.querySelectorAll('[data-duxt-sidebar-tree] a'),
      (a) => a.getAttribute('href')
    );
    const install = paths.indexOf('/guides/install');
    assert.ok(
      install >= 0 && paths[install + 1] === '/guides/check-service',
      'sidebar must list /guides/check-service after /guides/install'
    );
    link(doc, '/guides/install', 'Installation', 'main [role=note]');
  });
  await page(origin, '/guides/install', (doc) => headings(doc, 'Installation'));
  await page(origin, '/', (doc) => {
    headings(doc, 'Plan your next harbour visit');
    assert.match(doc.title, /Harbour Docs/);
    assert.equal(
      doc.querySelector('meta[name=description]')?.getAttribute('content'),
      'Arrival and departure guides for visiting crews.'
    );
    link(doc, '/guides/arrival', 'Read the arrival guide', 'main');
  });
  await page(origin, '/guides/arrival', (doc) =>
    headings(doc, 'Arrival guide')
  );
}

async function verifyLocaleSwitch(origin: string) {
  const executable = browserPath();
  assert.ok(
    executable,
    'locale switch requires an installed Chromium-family browser (DUXT_BROWSER)'
  );
  const browser = await launchBrowser(executable);
  try {
    const page = await browser.newPage();
    await page.goto(origin + '/guides/first-run', {
      waitUntil: 'domcontentloaded'
    });
    await page.waitForFunction(() => {
      const root = document.querySelector('#__nuxt') as Element & {
        __vue_app__?: {
          config: { globalProperties: { $nuxt?: { isHydrating: boolean } } };
        };
      };
      return (
        root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false
      );
    });
    for (const [trigger, language, route] of [
      ['Change language', 'Deutsch', '/de-DE/guides/first-run'],
      ['Sprache wechseln', 'English (UK)', '/guides/first-run']
    ]) {
      await page.getByRole('button', { name: trigger, exact: true }).click();
      await page.getByRole('menuitem', { name: language, exact: true }).click();
      await page.waitForURL(origin + route);
    }
  } finally {
    await browser.close();
  }
}

async function verifySeparate(origin: string) {
  const variants = [
    {
      prefix: '',
      peer: '/de-DE',
      title: 'Set up the service',
      label: 'Setup',
      heading: 'requirements'
    },
    {
      prefix: '/de-DE',
      peer: '',
      title: 'Dienst einrichten',
      label: 'Dienst einrichten',
      heading: 'voraussetzungen'
    }
  ];
  for (const { prefix, peer, title, label, heading } of variants) {
    const moved = prefix + '/guides/first-run';
    await page(origin, moved, (doc) => {
      headings(doc, title);
      assert.ok(doc.getElementById(heading), `${moved}: missing #${heading}`);
      link(doc, moved, label, '[data-duxt-sidebar-tree]');
      const paths = Array.from(
        doc.querySelectorAll('[data-duxt-sidebar-tree] a'),
        (a) => a.getAttribute('href')
      );
      assert.ok(
        paths[0] === moved && paths.includes(prefix + '/guides/install'),
        moved + ': expected the ranked page before unranked siblings'
      );

      assert.ok(
        Array.from(doc.querySelectorAll('link[rel=alternate][hreflang]')).some(
          (entry) =>
            new URL(entry.getAttribute('href') ?? '', origin).pathname ===
            peer + '/guides/first-run'
        ),
        `${moved}: missing alternate locale link to ${peer}/guides/first-run`
      );
    });
    await page(origin, prefix + '/guides/troubleshooting', (doc) =>
      link(doc, moved + '#' + heading, undefined, 'main')
    );
    for (const old of ['setup', 'quick-setup']) {
      const url = prefix + '/guides/' + old;
      const response = await fetch(origin + url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(30_000)
      });
      const location = response.headers.get('location');
      assert.ok(
        response.status >= 300 && response.status < 400 && location,
        `${url}: expected a redirect, received ${response.status}`
      );
      assert.equal(new URL(location, origin).href, origin + moved, url);
      await response.body?.cancel();
    }
  }
  await verifyLocaleSwitch(origin);
}

type Arrangement = 'minimal' | 'separate';

async function verifyConsumer(
  context: string,
  snapshot: string,
  files: Map<string, string>,
  arrangement: Arrangement
) {
  const check = `${context} (${arrangement})`;
  const consumer = stageConsumerSite(check, snapshot);
  const separate = arrangement === 'separate';
  const content = separate
    ? join(consumer.site, '..', 'source')
    : consumer.site;
  try {
    write(
      consumer.site,
      'nuxt.config.ts',
      `export default defineNuxtConfig({
  extends: [${JSON.stringify(consumer.layer)}],
  i18n: { strategy: 'prefix_except_default', detectBrowserLanguage: false },
  linkChecker: { enabled: false }
});\n`
    );
    write(
      consumer.site,
      'app/app.config.ts',
      `export default defineAppConfig({
  duxt: ${JSON.stringify(
    separate
      ? {
          locales: ['en-GB', 'de-DE'],
          sources: [
            {
              path: relative(consumer.site, join(content, 'docs')),
              locales: ['en-GB', 'de-DE']
            }
          ]
        }
      : {
          locales: ['en-GB'],
          landing: { hero: { headline: 'Configured home' } }
        }
  )}
});\n`
    );
    const install =
      '---\ntitle: Installation\ndescription: Install the service.\n---\n';
    write(content, 'docs/1.guides/.navigation.yml', 'title: Guides\n');
    write(content, 'docs/1.guides/1.install.md', install);
    if (separate) {
      write(
        content,
        'docs/de-DE/1.guides/.navigation.yml',
        'title: Anleitungen\n'
      );
      write(content, 'docs/de-DE/1.guides/1.install.md', install);
    } else {
      write(
        content,
        'docs/1.guides/3.arrival.md',
        '---\ntitle: Arrival guide\ndescription: Arrive at the harbour.\n---\n'
      );
    }

    const installed = join(consumer.site, 'node_modules', consumer.layer);
    if (!separate) {
      const incompatible = readFileSync(
        new URL('./skill-fixture/incompatible.md', import.meta.url),
        'utf8'
      );
      assert.throws(
        () => checkSkillComponents('incompatible.md', incompatible, installed),
        {
          message:
            'incompatible.md: unsupported MDC component <duxt-skill-unsupported>'
        },
        'the incompatible example must fail specifically for its unsupported component'
      );
    }
    const names = separate ? ['translated-move'] : ['new-page', 'landing-edit'];
    for (const name of names) {
      for (const [path, body] of example(files, name)) {
        checkSkillComponents(
          'examples/' + name + '.md: ' + path,
          body,
          installed
        );
        const file = join(content, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, body, { flag: 'wx' });
      }
    }

    const built = consumer.nuxt(['build', '--preset', 'node-server'], env);
    assert.equal(built.status, 0, `Nuxt build failed\n${built.output}`);
    await served(consumer.site, separate ? verifySeparate : verifyMinimal);
    console.log(`${check}: served examples passed`);
  } catch (error) {
    throw new Error(
      `${check}: ${error instanceof Error ? error.message : error}`,
      { cause: error }
    );
  } finally {
    consumer.remove();
  }
}

const snapshot = mkdtempSync(join(tmpdir(), 'duxt-skill-release-'));
try {
  const sha = git(
    'rev-parse',
    '--verify',
    '--end-of-options',
    ref + '^{commit}'
  );
  const manifest = JSON.parse(
    git('show', sha + ':packages/duxt/package.json')
  ) as { version: string };
  const context = `check:skill ${ref} (${sha}, Duxt ${manifest.version})`;
  console.log(context);
  const tag = /^(?:refs\/tags\/)?duxt@v(.+)$/.exec(ref);
  assert.ok(
    !tag || tag[1] === manifest.version,
    `${context}: tag and layer version disagree`
  );
  const archive = join(snapshot, 'release.tar');
  const structural = process.env.DUXT_OFFLINE === '1';
  execFileSync(
    'git',
    [
      'archive',
      '-o',
      archive,
      sha,
      '--',
      'skills/duxt',
      ...(structural ? [] : ['packages/duxt', 'README.md', 'LICENSE'])
    ],
    { cwd: workspace }
  );
  execFileSync('tar', ['-xf', archive, '-C', snapshot]);
  try {
    const files = readSkillArtifact(join(snapshot, 'skills/duxt'));
    for (const name of ['new-page', 'landing-edit', 'translated-move'])
      example(files, name);
    console.log(`${context}: exported skill, links and example fences passed`);
    if (!structural) {
      try {
        git(
          'diff',
          '--quiet',
          sha,
          '--',
          'pnpm-lock.yaml',
          'pnpm-workspace.yaml',
          '.npmrc',
          'patches'
        );
      } catch {
        throw new Error(
          'dependency inputs differ from the target; run from its checkout after pnpm install --frozen-lockfile'
        );
      }
      const part = process.env.CI_CHECK_PART;
      assert.ok(
        !part || part === 'minimal' || part === 'separate',
        `unknown skill check part: ${part}`
      );
      for (const arrangement of ['minimal', 'separate'] as const) {
        if (!part || part === arrangement)
          await verifyConsumer(context, snapshot, files, arrangement);
      }
    }
  } catch (error) {
    throw new Error(
      `${context}: ${error instanceof Error ? error.message : error}`
    );
  }
} finally {
  rmSync(snapshot, { recursive: true, force: true });
}
