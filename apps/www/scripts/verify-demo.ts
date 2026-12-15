import { pathToFileURL } from 'node:url';

export async function verifyDemo(origin: string, request = fetch) {
  const options = {
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000)
  } as const;
  const pages = [
    '/',
    '/docs',
    '/openapi',
    '/bruno',
    '/wiki',
    '/changelog',
    '/terraform',
    '/showcase'
  ];
  await Promise.all(
    pages.map(async (path) => {
      const response = await request(new URL(path, origin), options);
      if (
        response.status !== 200 ||
        !response.headers.get('content-type')?.includes('text/html')
      )
        throw new Error(
          `${path}: expected demo HTML, received HTTP ${response.status}`
        );
      if (!(await response.text()).includes('<main'))
        throw new Error(`${path}: demo HTML is missing its main content`);
    })
  );

  const path = '/echo/deploy-probe';
  const response = await request(
    new URL(`${path}?probe=cutover`, origin),
    options
  );
  if (
    response.status !== 200 ||
    !response.headers.get('content-type')?.includes('application/json')
  )
    throw new Error(
      `${path}: expected echo JSON, received HTTP ${response.status}`
    );
  const body = (await response.json()) as {
    method?: string;
    path?: string;
    query?: { probe?: string };
  } | null;
  if (
    body?.method !== 'GET' ||
    body.path !== path ||
    body.query?.probe !== 'cutover'
  )
    throw new Error(
      `${path}: response did not come from the demo echo handler`
    );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await verifyDemo('https://demo.duxt.page');
  console.log(
    'The demo pages and same-origin echo are ready for the docs cutover.'
  );
}
