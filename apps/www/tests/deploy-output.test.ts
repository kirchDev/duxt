import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const compare = fileURLToPath(
  new URL('../scripts/compare-deploy-output.ts', import.meta.url)
);

it('compares paths and bytes of the Worker and all public assets', () => {
  const root = mkdtempSync(join(tmpdir(), 'deploy-output-'));
  try {
    const first = join(root, 'first');
    const second = join(root, 'second');
    for (const dir of [first, second]) {
      mkdirSync(join(dir, 'public', '.well-known'), { recursive: true });
      mkdirSync(join(dir, 'server'));
      writeFileSync(join(dir, 'server', 'index.mjs'), 'export default 1;');
      writeFileSync(
        join(dir, 'public', '.well-known', 'assetlinks.json'),
        '[]'
      );
    }

    const run = () =>
      execFileSync(process.execPath, [compare, first, second], {
        encoding: 'utf8',
        stdio: 'pipe'
      });

    const manifest = (source: string, part: string) => {
      execFileSync(process.execPath, [compare, '--manifest', source], {
        env: { ...process.env, RUNNER_TEMP: root, CI_CHECK_PART: part }
      });
      return readFileSync(join(root, part + '.txt'), 'utf8');
    };
    expect(run()).toContain('2 identical files');
    const original = manifest(first, 'first');
    expect(original).toContain('.well-known/assetlinks.json');
    expect(manifest(second, 'second')).toEqual(original);

    writeFileSync(join(second, 'server', 'index.mjs'), 'export default 2;');
    expect(manifest(second, 'second')).not.toEqual(original);
    rmSync(join(second, 'public', '.well-known', 'assetlinks.json'));
    writeFileSync(join(second, 'public', '.well-known', 'other.json'), '[]');
    expect(run).toThrow(/changed: server\/index\.mjs/);
    expect(run).toThrow(/missing: public\/\.well-known\/assetlinks\.json/);
    expect(run).toThrow(/added: public\/\.well-known\/other\.json/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
