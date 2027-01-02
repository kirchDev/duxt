import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { checkStaticSeo } from '../scripts/static-seo';

const roots: string[] = [];
function site(head: string) {
  const root = mkdtempSync(join(tmpdir(), 'duxt-static-seo-'));
  roots.push(root);
  writeFileSync(join(root, 'index.html'), `<head>${head}</head>`);
  return root;
}
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);
it('finds a second canonical and a bad origin beyond the first read', () => {
  const root = site(
    '<link rel="canonical" href="https://duxt.app">' +
      `<title>${'文'.repeat(12_000)}</title>` +
      "<LINK HREF='https://wrong.example/page' REL = 'canonical'>"
  );
  expect(checkStaticSeo(root, 'https://duxt.app')).toEqual({
    pages: 1,
    urls: 2,
    failures: [
      'index.html: expected one canonical, found 2',
      'index.html: unexpected SEO origin: https://wrong.example/page'
    ]
  });
});
it('recognises a refresh beyond the first read', () => {
  const root = site(
    `<title>${'a'.repeat(32_768)}</title>` +
      "<META content='0;url=/new' HTTP-EQUIV = 'refresh'>"
  );
  expect(checkStaticSeo(root, 'https://duxt.app')).toEqual({
    pages: 0,
    urls: 0,
    failures: []
  });
});
it('ignores a foreign preload whose URL contains canonical', () => {
  const root = site(
    '<link rel="preload" href="https://elsewhere.example/canonical">' +
      '<link rel="canonical" href="https://duxt.app">'
  );
  expect(checkStaticSeo(root, 'https://duxt.app')).toEqual({
    pages: 1,
    urls: 1,
    failures: []
  });
});
it('preserves UTF-8 in the origin error for a short head', () => {
  const root = site(
    '<link rel="canonical" href="https://duxt.app">' +
      '<meta property="og:url" content="https://wrong.example/文🎨">'
  );
  expect(checkStaticSeo(root, 'https://duxt.app')).toEqual({
    pages: 1,
    urls: 2,
    failures: ['index.html: unexpected SEO origin: https://wrong.example/文🎨']
  });
});
it.each(['index.html', 'other.html'])(
  'never completes a truncated head in %s with bytes from the other page',
  (truncated) => {
    const html = '<head><link rel="canonical" href="https://duxt.app"></head>';
    const root = site('');
    for (const file of ['index.html', 'other.html'])
      writeFileSync(
        join(root, file),
        file === truncated ? html.slice(0, -7) : html
      );
    expect(checkStaticSeo(root, 'https://duxt.app')).toEqual({
      pages: 2,
      urls: 1,
      failures: [`${truncated}: expected one canonical, found 0`]
    });
  }
);
it('requires effective no-store rules for both root and nested split payloads', () => {
  const root = site('<link rel="canonical" href="https://duxt.app">');
  const check = () =>
    checkStaticSeo(root, 'https://duxt.app', false, true).failures;
  expect(check()).toHaveLength(2);
  const headers = join(root, '_headers');
  writeFileSync(
    headers,
    '/_payload.json\n  Cache-Control: no-store\n/*/_payload.json\n  Cache-Control: public\n'
  );
  expect(check()).toEqual([expect.stringContaining('/*/_payload.json')]);
  writeFileSync(
    headers,
    '/_payload.json\n  Cache-Control: no-store\n/*/_payload.json\n  cache-control: no-store\n'
  );
  expect(check()).toEqual([]);
});
it.each(['canonical', 'og:url', 'hreflang'])(
  'rejects a dev origin in deployed %s',
  (kind) => {
    const canonical = '<link href="https://duxt.app" rel="canonical">';
    const bad =
      kind === 'canonical'
        ? '<link rel="canonical" href="http://localhost:3000">'
        : kind === 'og:url'
          ? '<meta content="http://localhost:3000" property="og:url">'
          : '<link hreflang="de-DE" href="http://localhost:3000/de-DE" rel="alternate">';
    expect(
      checkStaticSeo(
        site(kind === 'canonical' ? bad : canonical + bad),
        'https://duxt.app'
      ).failures
    ).toContainEqual(expect.stringContaining('localhost:3000'));
  }
);
it('checks sitemap origins and requires the referenced locale files', () => {
  const root = site('<link rel="canonical" href="https://duxt.app">');
  mkdirSync(join(root, '__sitemap__'));
  writeFileSync(
    join(root, 'sitemap_index.xml'),
    '<sitemapindex><sitemap><loc>https://duxt.app/__sitemap__/en.xml</loc></sitemap></sitemapindex>'
  );
  expect(
    checkStaticSeo(root, 'https://duxt.app', true).failures
  ).toContainEqual(expect.stringContaining('missing'));
  writeFileSync(
    join(root, '__sitemap__/en.xml'),
    '<urlset><url><loc>http://localhost:3000/guide</loc></url></urlset>'
  );
  expect(
    checkStaticSeo(root, 'https://duxt.app', true).failures
  ).toContainEqual(expect.stringContaining('localhost:3000/guide'));
  writeFileSync(
    join(root, '__sitemap__/en.xml'),
    '<urlset><url><loc>https://duxt.app/guide</loc></url></urlset>'
  );
  expect(checkStaticSeo(root, 'https://duxt.app', true).failures).toEqual([]);
});
