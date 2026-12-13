import type { H3Event } from 'h3';

export type HealthStatus = 'pass' | 'warn' | 'fail';

const mediaTypes = [
  'text/plain',
  'application/health+json',
  'application/json'
] as const;

function responseType(accept: string | undefined) {
  const ranges = (accept ?? '*/*')
    .toLowerCase()
    .split(',')
    .map((entry) => {
      const [range, ...params] = entry
        .trim()
        .split(';')
        .map((part) => part.trim());
      const quality = params
        .find((param) => /^q\s*=/.test(param))
        ?.split('=')[1];
      const q = quality === undefined ? 1 : Number(quality);
      return { range, q: q >= 0 && q <= 1 ? q : 0 };
    });
  const preferences = mediaTypes.map((type) => {
    const matches = [type, `${type.split('/')[0]}/*`, '*/*'];
    for (const [index, range] of matches.entries()) {
      const match = ranges.find((entry) => entry.range === range);
      if (match) return { type, q: match.q, specificity: 2 - index };
    }
    return { type, q: 0, specificity: 0 };
  });
  const best = preferences.sort(
    (a, b) => b.q - a.q || b.specificity - a.specificity
  )[0];
  return best?.q ? best.type : 'text/plain';
}

export function setHealthHeaders(event: H3Event) {
  setHeader(event, 'cache-control', 'no-store');
  setHeader(event, 'vary', 'Accept');
}

export function healthResponse(
  event: H3Event,
  status: HealthStatus,
  checks: Record<string, HealthStatus>
) {
  const type = responseType(getHeader(event, 'accept'));
  setHeader(
    event,
    'content-type',
    type === 'text/plain' ? `${type}; charset=utf-8` : type
  );
  setResponseStatus(event, status === 'fail' ? 503 : 200);
  if (event.method === 'HEAD') return '';

  const entries = Object.entries(checks).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  if (type !== 'text/plain') {
    return {
      status,
      checks: Object.fromEntries(
        entries.map(([id, status]) => [id, [{ status }]])
      )
    };
  }

  const summary = status === 'fail' ? 'FAIL' : 'OK';
  if (!Object.hasOwn(getQuery(event), 'verbose')) return summary;

  const lines = entries.map(([id, status]) =>
    status === 'fail'
      ? `[-] ${id}`
      : `[+] ${id}${status === 'warn' ? ' warn' : ''}`
  );
  return [...lines, summary].join('\n');
}
