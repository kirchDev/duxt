#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = mkdtempSync(join(tmpdir(), 'duxt-deploy-determinism-'));
const cwd = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'output');
const first = join(root, 'first');

function build() {
  execFileSync('pnpm', ['exec', 'nuxt', 'build'], {
    cwd,
    env: {
      ...process.env,
      NITRO_PRESET: 'cloudflare-module',
      NODE_OPTIONS:
        `${process.env.NODE_OPTIONS || ''} --max-old-space-size=8192`.trim(),
      NUXT_PUBLIC_I18N_BASE_URL: 'https://duxt.app',
      NUXT_SITE_URL: 'https://duxt.app',
      DUXT_DOCS_RELEASES: 'all',
      DUXT_DEPLOY_DETERMINISM_DIR: root
    },
    stdio: 'inherit'
  });
  const devtoolsHtml = readFileSync(
    join(output, 'public/0.12.x/reference/devtools/index.html'),
    'utf8'
  );
  const inlinePayload = devtoolsHtml.match(
    /<script[^>]+id="__NUXT_DATA__"[^>]*>(.*?)<\/script>/s
  )?.[1];
  if (!inlinePayload) throw new Error('The devtools payload is missing');
  const devtoolsPayload = JSON.parse(inlinePayload) as [
    { _errors: number; state: number },
    ...unknown[]
  ];
  const errorsRef = devtoolsPayload[devtoolsPayload[0]._errors] as [
    'ShallowReactive',
    number
  ];
  const errors = devtoolsPayload[errorsRef[1]] as Record<string, unknown>;
  if (Object.keys(errors).some((key) => key.startsWith('i-')))
    throw new Error('Icon cache misses changed the prerendered error keys');

  const [, stateIndex] = devtoolsPayload[devtoolsPayload[0].state] as [
    'Reactive',
    number
  ];
  const stateKeys = Object.keys(
    devtoolsPayload[stateIndex] as Record<string, unknown>
  );
  const orderedStateKeys = stateKeys.toSorted();
  if (
    !stateKeys.includes('$sduxt-outline') ||
    stateKeys.some((key, index) => key !== orderedStateKeys[index])
  )
    throw new Error(
      'The prerendered state must contain the outline in key order'
    );
}

try {
  build();
  const part = process.env.CI_CHECK_PART;
  if (!part) {
    renameSync(output, first);
    build();
  } else if (part !== 'first' && part !== 'second') {
    throw new Error('Unknown Workers build');
  }
  execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('./compare-deploy-output.ts', import.meta.url)),
      part ? '--manifest' : first,
      output
    ],
    { stdio: 'inherit' }
  );
} finally {
  rmSync(root, { force: true, recursive: true });
}
