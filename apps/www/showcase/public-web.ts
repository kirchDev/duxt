import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3]
] as const) {
  blocked.addSubnet(address, bits);
}
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');
blocked.addSubnet('3fff::', 20, 'ipv6');

function publicAddress(address: string, family: number) {
  return family === 4
    ? !blocked.check(address)
    : /^[23]/.test(address) && !blocked.check(address, 'ipv6');
}

export async function getPublicPage(input: string, maxBytes = 2 * 1024 * 1024) {
  const url = new URL(input);
  const { hostname } = url;
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    isIP(hostname) ||
    !/^[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]*$/.test(hostname)
  ) {
    throw new Error('Use a public HTTPS hostname.');
  }
  const signal = AbortSignal.timeout(10_000);
  const addresses = await lookup(hostname, { all: true });
  const selected = addresses.find(({ family }) => family === 4) ?? addresses[0];
  if (
    !selected ||
    addresses.some(({ address, family }) => !publicAddress(address, family))
  ) {
    throw new Error('The hostname must resolve only to public addresses.');
  }

  return new Promise<{
    status: number;
    type: string;
    body: Buffer;
    location?: string;
  }>((resolve, reject) => {
    const connection = request(
      {
        hostname: selected.address,
        servername: hostname,
        path: url.pathname + url.search,
        headers: { Host: hostname, 'User-Agent': 'duxt-showcase/1.0' },
        agent: false,
        signal
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const type = response.headers['content-type'] ?? '';
        const location = response.headers.location;
        if (status >= 300) {
          response.destroy();
          resolve({ status, type, location, body: Buffer.alloc(0) });
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy(
              new Error('The response exceeds the download limit.')
            );
          } else {
            chunks.push(chunk);
          }
        });
        response.on('error', reject);
        response.on('end', () =>
          resolve({ status, type, body: Buffer.concat(chunks) })
        );
      }
    );
    connection.on('error', reject);
    connection.end();
  });
}

export async function reachWebsite(website: string) {
  const result = await getPublicPage(website);
  if (result.location || (result.status >= 300 && result.status < 400)) {
    throw new Error('The site redirected. Submit its final canonical URL.');
  }
  if (
    result.status !== 200 ||
    !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(result.type)
  ) {
    throw new Error(
      'The website must return an HTML page at its submitted URL.'
    );
  }
  return result.body.toString('utf8');
}
