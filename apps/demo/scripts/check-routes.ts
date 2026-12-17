import { fileURLToPath } from 'node:url';
import {
  checkRoutes,
  DEPLOYMENT_ROUTES as docsRoutes,
  type DeploymentRoute
} from '../../www/scripts/check-routes.ts';

export const DEPLOYMENT_ROUTES: readonly DeploymentRoute[] = [
  ...docsRoutes.filter(
    ({ route }) =>
      ![
        '/{page}',
        '/{section}',
        '/{release-tag}/**',
        '/demo/**',
        '/api/landing/echo'
      ].includes(route)
  ),
  {
    route: '/{page}',
    method: 'GET',
    delivery: 'asset',
    d1: false,
    why: 'The build prerenders pages reached from the section navigation.',
    fallback: 'Nitro renders other pages from Content on request.',
    probes: [
      'index.html',
      'docs/index.html',
      'openapi/index.html',
      'bruno/index.html',
      'wiki/index.html',
      'wiki/lumen-harbour/index.html',
      'wiki/category/beacons/index.html',
      'changelog/index.html',
      'terraform/index.html',
      'showcase/index.html'
    ],
    handlers: ['/**']
  },
  {
    route: '/echo',
    method: 'ANY',
    delivery: 'worker',
    d1: false,
    why:
      'The one endpoint behind the try-it clients of both API references. It ' +
      'answers from the request alone — a POST from its body, every other method ' +
      'on it or on any path under it by echoing what was sent — so nothing is ' +
      'stored and no collection is read.',
    fallback: 'None: every request runs.',
    probes: ['echo'],
    handlers: ['/echo', '/echo/**:path']
  },
  {
    route: '/v2.x/changelog/feed.json',
    method: 'ANY',
    delivery: 'worker',
    d1: false,
    why:
      'A fixture: a live handler under a prefix the per-version changelog ' +
      'used to have, which the retired-changelog redirects (#220) must leave ' +
      'alone. It answers a constant and reads nothing.',
    fallback: 'None: every request runs.',
    probes: ['v2.x/changelog/feed.json'],
    handlers: ['/v2.x/changelog/feed.json']
  }
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await checkRoutes(new URL('../', import.meta.url), DEPLOYMENT_ROUTES, true);
}
