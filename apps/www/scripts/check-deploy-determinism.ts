#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync } from 'node:fs';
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
}

try {
  build();
  renameSync(output, first);
  build();
  execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('./compare-deploy-output.ts', import.meta.url)),
      first,
      output
    ],
    { stdio: 'inherit' }
  );
} finally {
  rmSync(root, { force: true, recursive: true });
}
