import { createServer } from 'node:http';

const mode = process.env.SEO_FIXTURE_MODE;
if (mode === 'startup-stall')
  await new Promise(() => setInterval(() => {}, 1000));
if (mode === 'startup-exit') process.exit(17);
const origin = process.env.NUXT_SITE_URL;
const locales = ['en-GB', 'en-US', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT', 'pt-BR'];
const pages = new Map(
  [
    '/',
    '/getting-started/installation',
    '/de-DE/getting-started/installation',
    '/does-not-exist',
    '/wiki',
    '/wiki/category/modes',
    '/wiki/category/unpaged',
    '/wiki/disambiguation',
    '/de-DE/wiki',
    '/de-DE/wiki/category/unpaged',
    '/de-DE/wiki/category/modes',
    '/demo',
    '/en-US/demo',
    '/de-DE/demo',
    '/demo/openapi',
    '/de-DE/demo/openapi',
    '/demo/v1.x/openapi',
    '/demo/v1.x/openapi/shipments',
    '/demo/v1.x/openapi/shipments/createshipment',
    '/demo/v1.x/openapi/shipments/listshipments',
    // Editions (#198): three defaults and one older version.
    '/php/install',
    '/go/install',
    '/rust/install',
    '/go/v1/install'
  ].map((route) => [route, renderPage(route)])
);

function renderPage(route) {
  const fallback =
    route === '/de-DE/demo' ||
    route === '/de-DE/demo/openapi' ||
    (route.startsWith('/de-DE/wiki') && !route.endsWith('/modes'));
  const noindex =
    route === '/does-not-exist' ||
    route === '/demo/v1.x/openapi' ||
    route === '/go/v1/install' ||
    fallback;
  const canonical = route.startsWith('/demo/v1.x/openapi/shipments')
    ? '/demo/openapi'
    : route === '/go/v1/install'
      ? '/go/install'
      : route;
  const title =
    route === '/de-DE/wiki/category/modes'
      ? 'Spielmodi'
      : route.endsWith('/openapi')
        ? 'Harbour'
        : 'Overview';
  return `<html><head>
    <link rel="canonical" href="${origin}${canonical}">
    ${mode === 'missing-machine-links' ? '' : `${route.endsWith('/unpaged') ? '' : `<link rel="alternate" type="text/markdown" href="${route}.md">`}<link rel="describedby" href="/llms.txt">`}
    ${[...locales, 'x-default'].map((locale) => `<link rel="alternate" hreflang="${locale}" href="${origin}${route}">`).join('')}
    <meta name="robots" content="${noindex ? 'noindex' : 'index'}">
    <meta property="og:title" content="Title">
    <meta property="og:description" content="Description">
    <meta property="og:image" content="${origin}/image.svg">
    <meta property="og:locale" content="en_GB">
    ${locales
      .slice(mode === 'missing-alternate' ? 2 : 1)
      .map(
        (locale) =>
          `<meta property="og:locale:alternate" content="${locale.replace('-', '_')}">`
      )
      .join('')}
    <script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'WebSite' }, { '@type': 'TechArticle' }, { '@type': 'BreadcrumbList' }] })}</script>
  </head><body><h1>${title}</h1>${fallback ? '<div role="status">Reading English (UK)</div>' : ''}</body></html>`;
}

let docRequests = 0;
const server = createServer((req, res) => {
  const route = req.url;
  if (route === '/getting-started/installation') docRequests++;
  if (mode === 'premature-exit') return;
  if (route === '/image.svg' && mode !== 'missing-share-image') {
    res.setHeader('content-type', 'image/svg+xml');
    res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
    return;
  }
  if (route === '/__sitemap__/en-GB.xml') {
    res.setHeader('content-type', 'application/xml');
    res.end(
      `<urlset>${['/', '/php/install', '/go/install', '/rust/install']
        .map((path) => `<url><loc>${origin}${path}</loc></url>`)
        .join('')}</urlset>`
    );
    return;
  }
  if (!pages.has(route)) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Unknown fixture route');
    return;
  }
  if (mode === 'stall' && route === '/getting-started/installation') return;
  if (mode === 'body-stall' && route === '/getting-started/installation') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.write('<html><head>');
    return;
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (mode === 'http500' && docRequests === 5) {
    res.writeHead(500);
    res.end('<html><head><title>Render failed</title></head></html>');
    return;
  }
  if (mode === 'redirect' && route === '/getting-started/installation') {
    res.writeHead(302, { location: '/' });
    res.end('<head><title>Redirect</title></head>');
    return;
  }
  if (mode === 'json' && route === '/getting-started/installation')
    res.setHeader('content-type', 'application/json');
  res.statusCode =
    route === '/does-not-exist' && mode !== 'wrong404' ? 404 : 200;
  res.end(pages.get(route));
});
server.listen(Number(process.env.NITRO_PORT), process.env.NITRO_HOST, () => {
  console.log(`Listening on ${origin}`);
  if (mode === 'premature-exit') setTimeout(() => process.exit(18), 50);
});
