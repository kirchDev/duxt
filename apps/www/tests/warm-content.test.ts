import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { prefixesOf } from '../scripts/warm-content';

describe('prefixesOf', () => {
  it('reads every version prefix and every locale prefix once', () => {
    const listing = [
      '- / — v0.10.0 (current, default)',
      '  locales: en-GB → /, de-DE → /de-DE, pt-BR → /pt-BR',
      '  source: kirchDev/duxt, tag duxt@v0.10.0, docs',
      '- /demo/v1.x — v1.x (eol)',
      '  locales: en-GB → /demo/v1.x',
      '- /v0.8.1 — v0.8.1 (deprecated)',
      '  locales: en-GB → /v0.8.1, de-DE → /de-DE/v0.8.1'
    ].join('\n');

    expect(prefixesOf(listing)).toEqual([
      '/',
      '/de-DE',
      '/pt-BR',
      '/demo/v1.x',
      '/v0.8.1',
      '/de-DE/v0.8.1'
    ]);
  });
});

it('warms the docs and leaves redirected demo prefixes alone', async () => {
  const listing = [
    '- / — current',
    '  locales: en-GB → /, de-DE → /de-DE',
    '- /demo — demo',
    '- /demo/terraform — terraform',
    '- /demo/wiki — wiki',
    '  locales: de-DE → /de-DE/demo/wiki',
    '- /0.14.x — historical',
    '  locales: fr-FR → /fr-FR/0.14.x'
  ].join('\n');
  const warmed: string[] = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const { name, arguments: args } = JSON.parse(body).params;
    const text = name === 'list_versions' ? listing : '';
    if (name === 'list_pages') warmed.push(args.prefix);
    response.end(JSON.stringify({ result: { content: [{ text }] } }));
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Missing fixture address');
    }
    const script = fileURLToPath(
      new URL('../scripts/warm-content.ts', import.meta.url)
    );
    const run = promisify(execFile);
    const { stdout } = await run(
      process.execPath,
      [script, `http://127.0.0.1:${address.port}`],
      { timeout: 5000 }
    );

    expect(warmed).toEqual(['/', '/de-DE', '/0.14.x', '/fr-FR/0.14.x']);
    expect(stdout).toContain('4 of 4 prefixes warm');
  } finally {
    server.close();
  }
});
