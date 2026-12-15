const destination = 'https://demo.duxt.page';
const locales = new Set(['en-US', 'de-DE', 'es-ES', 'fr-FR', 'pt-PT', 'pt-BR']);
const editions = new Set(['main', 'v3.x', 'v2.x', 'v1.x']);
const assets = new Set([
  'ornament.png',
  'pipeline.svg',
  'screenshot-dark.png',
  'screenshot.png',
  'spinner.gif',
  'terminal.cast'
]);
// Release pages published under the retired versioned changelog prefixes.
const releases = new Set([
  'v0.5.0',
  'v0.4.1',
  'v0.4.0',
  'v0.3.0',
  'v0.2.0',
  'v0.1.0'
]);

const docsLandings = new Map([
  ['nesting', 'nesting/harbour/arrival'],
  ['nesting/harbour', 'nesting/harbour/arrival'],
  ['nesting/overview', 'nesting/harbour/arrival'],
  ['nesting/ridge', 'nesting/ridge/path']
]);

export function legacyDemoRedirect(url: string) {
  const queryStart = url.indexOf('?');
  const search = queryStart === -1 ? '' : url.slice(queryStart);
  const path = queryStart === -1 ? url : url.slice(0, queryStart);
  const parts = path.replace(/\/+$/, '').slice(1).split('/');
  const locale = locales.has(parts[0] ?? '') ? `/${parts.shift()}` : '';
  const area = parts.shift();
  if (area !== 'demo' && area !== 'tf') return;

  const edition =
    editions.has(parts[0] ?? '') && area === 'demo' ? parts.shift() : undefined;
  const version = edition && edition !== 'v3.x' ? `/${edition}` : '';
  const section = parts[0];
  const tail = parts.slice(1).join('/');
  let target: string;
  let status = 301;

  if (area === 'tf') {
    target = ['terraform', ...parts].join('/');
  } else if (section === 'echo' && !edition) {
    target = parts.join('/');
    status = 308;
  } else if (section === 'api' || section === 'openapi') {
    target = `${version}/openapi${tail ? `/${tail}` : ''}`.slice(1);
  } else if (section === 'collection' || section === 'bruno') {
    target = ['bruno', ...parts.slice(1)].join('/');
  } else if (section === 'changelog' && version && tail !== 'feed.json') {
    target = releases.has(tail) ? `changelog/${tail}` : 'changelog';
  } else if (
    section === 'changelog' &&
    edition === 'v2.x' &&
    tail === 'feed.json'
  ) {
    target = 'v2.x/changelog/feed.json';
  } else if (
    section &&
    ['wiki', 'terraform', 'changelog', 'changelog-flat'].includes(section)
  ) {
    target = parts.join('/');
  } else if (section && assets.has(section)) {
    target = `assets/${parts.join('/')}`;
  } else {
    const page = parts.join('/');
    target = [`docs${version}`, docsLandings.get(page) ?? page]
      .filter(Boolean)
      .join('/');
  }
  const localized =
    status !== 308 &&
    target !== 'v2.x/changelog/feed.json' &&
    !target.startsWith('assets/');
  return {
    location: `${destination}${localized ? locale : ''}/${target}${search}`,
    status
  };
}
