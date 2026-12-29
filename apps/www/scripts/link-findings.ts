/**
 * What the deploy holds against the link check: the broken internal links and
 * fragments the checker found over every page of the build, and the ones
 * `link-baseline.jsonl` already records. Only a finding the baseline lacks
 * fails.
 */
export type LinkFinding = {
  route: string;
  link: string;
  rule: string;
  message?: string;
};

/** The checker's rules for a link that leads to no page and to no element. */
export const brokenLinkRules = ['no-error-response', 'missing-hash'];

const key = ({ route, link, rule }: LinkFinding) =>
  JSON.stringify({ route, link, rule });

function internal(link: string, origin: string) {
  if (!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(link)) return true;
  try {
    return new URL(link, origin).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

/**
 * A switch to a version without the page carries the page in its hash
 * (`versionSwitchLink`). That names no element, on whatever page it lands.
 */
const versionSwitch = (link: string) => /^[^#]*#version-from=%2F/.test(link);

const text = (value: unknown): value is string => typeof value === 'string';

/** The broken internal links and fragments in the checker's JSON report. */
export function brokenLinks(report: unknown, origin: string): LinkFinding[] {
  const malformed = new Error('The link report is not a list of page reports.');
  if (!Array.isArray(report)) throw malformed;
  const found = new Map<string, LinkFinding>();
  for (const page of report as { route?: unknown; reports?: unknown }[]) {
    if (!text(page?.route) || !Array.isArray(page.reports)) throw malformed;
    for (const { link, error } of page.reports as {
      link?: unknown;
      error?: unknown;
    }[]) {
      if (!text(link) || !Array.isArray(error)) throw malformed;
      for (const { name, message } of error as {
        name?: unknown;
        message?: unknown;
      }[]) {
        if (!text(name)) throw malformed;
        if (!brokenLinkRules.includes(name) || !internal(link, origin))
          continue;
        if (name === 'missing-hash' && versionSwitch(link)) continue;
        const finding = {
          route: page.route,
          link,
          rule: name,
          ...(text(message) && { message })
        };
        found.set(key(finding), finding);
      }
    }
  }
  return [...found.values()];
}

/** One finding a line, as `baselineLine` writes it. */
export function readBaseline(source: string): LinkFinding[] {
  return source
    .split('\n')
    .map((line, index) => [line.trim(), index + 1] as const)
    .filter(([line]) => line)
    .map(([line, number]) => {
      let entry: Partial<LinkFinding> | undefined;
      try {
        entry = JSON.parse(line);
      } catch {
        entry = undefined;
      }
      if (!text(entry?.route) || !text(entry.link) || !text(entry.rule))
        throw new Error(
          `Line ${number} of the link baseline is not a finding: ${line}`
        );
      return { route: entry.route, link: entry.link, rule: entry.rule };
    });
}

export const baselineLine = ({ route, link, rule }: LinkFinding) =>
  JSON.stringify({ route, link, rule });

/**
 * Holds a build's report against the baseline. `fresh` fails the build;
 * `resolved` are baseline lines no page gives a reason for any more.
 */
export function compareLinks(
  report: unknown,
  baseline: LinkFinding[],
  origin: string
) {
  const found = brokenLinks(report, origin);
  const known = new Set(baseline.map(key));
  const current = new Set(found.map(key));
  const byPage = (a: LinkFinding, b: LinkFinding) =>
    key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
  return {
    found,
    fresh: found.filter((finding) => !known.has(key(finding))).sort(byPage),
    resolved: baseline.filter((entry) => !current.has(key(entry))).sort(byPage)
  };
}

export function describeFinding({ route, link, rule, message }: LinkFinding) {
  return `${route} links to ${link}: ${message ?? 'broken'} (${rule})`;
}
