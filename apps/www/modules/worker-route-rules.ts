import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Nuxt } from '@nuxt/schema';

/**
 * The site repeats most paths under every language and edition. Give the
 * bundler one JSON string instead of tens of thousands of object literals.
 * The generated code rebuilds rou3's null-prototype tables, including the
 * single default method and the original references used by matchAll.
 */
function table(groups: Map<string, [string, number][]>, rules: string[]) {
  const shapes = new Map<string, number>();
  const rows = [];
  for (const [prefix, paths] of groups) {
    // The accepted spelling below excludes spaces, including for empty suffixes.
    const key = paths.map(([suffix]) => suffix).join(' ');
    if (!shapes.has(key)) shapes.set(key, shapes.size);
    rows.push([prefix, shapes.get(key), paths.map(([, index]) => index)]);
  }
  const names = Array.from(shapes.keys(), (key) => key.split(' '));
  const json = JSON.stringify(JSON.stringify([names, rows]));
  return `(() => {
    const [names, rows] = JSON.parse(${json});
    const rules = [${rules.join(',')}];
    const routes = Object.create(null);
    for (const [prefix, shape, ids] of rows) {
      const suffixes = names[shape];
      for (let i = 0; i < ids.length; i++) {
        routes[prefix + suffixes[i]] = {__proto__:null,"":[rules[ids[i]]]};
      }
    }
    return routes;
  })()`;
}

/** Recognise the complete static table of Nuxt's generated match-all router. */
function pack(line: string, name: string) {
  const start = `const ${name} = /* @__PURE__ */ (() => { const `;
  // Inspect the entire matcher. A new line could hide another table access.
  if (!line.startsWith(start) || !line.endsWith('return r.reverse();}})()'))
    return;
  const rule =
    /\$(\d+)=\{(?:redirect: "\/[\w./~-]*"(?:,prerender: false)?|prerender: (?:true|false)(?:,payload: false)?)\},/y;
  rule.lastIndex = start.length;
  const rules: string[] = [];
  let at = start.length;
  for (let match = rule.exec(line); match; match = rule.exec(line)) {
    if (match[1] !== String(rules.length)) return;
    rules.push(`$${match[1]}`);
    at = rule.lastIndex;
  }
  const slot = `$${rules.length}=`;
  const header = slot + '{__proto__:null,';
  if (!line.startsWith(header, at)) return;
  const entry = /"(\/[\w./~-]*)":\{__proto__:null,"":\[\$(\d+)\],\},/y;
  const groups = new Map<string, [string, number][]>();
  const seen = new Set<string>();
  let end = at + header.length;
  while (line[end] !== '}') {
    entry.lastIndex = end;
    const match = entry.exec(line);
    if (!match) return;
    const path = match[1]!;
    const index = Number(match[2]);
    if (rules[index] !== `$${match[2]}` || seen.has(path)) return;
    seen.add(path);
    // Split after the first two segments. The exact spelling survives even
    // for paths with fewer segments or no locale or edition.
    const first = path.indexOf('/', 1);
    const split = first < 0 ? 0 : path.indexOf('/', first + 1);
    const prefix = split < 0 ? path : path.slice(0, split);
    const group = groups.get(prefix) ?? [];
    group.push([path.slice(prefix.length), index]);
    groups.set(prefix, group);
    end = entry.lastIndex;
  }
  if (seen.size < 1024) return;
  // Grouping can change key order. Only accept rou3's two direct lookups.
  // An extra reference (including enumeration) needs a fresh review.
  const tail = line.slice(end + 1);
  const id = `$${rules.length}`;
  const lookup = `let _n=${id}[p];if(_n===void 0&&p.charCodeAt(p.length-1)===47)_n=${id}[p.slice(0,-1)];`;
  if (!tail.includes(lookup) || tail.replace(lookup, '').includes(id)) return;
  return line.slice(0, at) + slot + table(groups, rules) + tail;
}

/** Keep both matchers, or leave the entire module as Nuxt wrote it. */
export function compactRouteRules(source: string) {
  const lines = source.split('\n');
  for (const name of ['sensitiveMatcher', 'foldedMatcher']) {
    const index = lines.findIndex((line) =>
      line.startsWith(`const ${name} = `)
    );
    if (index < 0) return source;
    const packed = pack(lines[index]!, name);
    if (!packed) return source;
    lines[index] = packed;
  }
  const result = lines.join('\n');
  return result.length < source.length ? result : source;
}

export default function workerRouteRules(_options: unknown, nuxt: Nuxt) {
  if (nuxt.options.dev || !process.env.NITRO_PRESET?.startsWith('cloudflare'))
    return;

  nuxt.hook('app:templates', ({ templates }) => {
    const index = templates.findIndex((t) => t.filename === 'route-rules.mjs');
    const template = templates[index];
    const original = template?.getContents;
    if (!original) {
      console.warn('[www] Missing Nuxt route-rules.mjs template.');
      return;
    }
    // Nuxt shares its built-in template across applications.
    templates[index] = {
      ...template,
      async getContents(context) {
        const source = await original.call(template, context);
        const flag = process.env.DUXT_W3_LITERAL_ROUTES;
        if (flag !== 'true' && flag !== 'false')
          throw new Error('Missing route encoding decision');
        const packed = flag === 'true' ? source : compactRouteRules(source);
        if (
          source.length < 1_000_000 ||
          (flag === 'false' && packed === source)
        )
          throw new Error('Missing complete website route table');
        if (process.env.W3_ROUTE_SOURCE === '1') {
          if (!process.env.RUNNER_TEMP)
            throw new Error('Missing runner directory');
          writeFileSync(
            join(process.env.RUNNER_TEMP, 'w3-route-source.mjs'),
            source,
            { mode: 0o600 }
          );
        }
        const sum = (s: string) => createHash('sha256').update(s).digest('hex');
        console.log(
          'W3_RULES ' +
            JSON.stringify({
              literal: flag === 'true',
              before: source.length,
              after: packed.length,
              source: sum(source),
              result: sum(packed)
            })
        );
        return packed;
      }
    };
  });
}
