import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  baselineLine,
  brokenLinkRules,
  compareLinks,
  describeFinding,
  readBaseline,
  type LinkFinding
} from './link-findings.ts';

const baselineName = 'apps/www/link-baseline.jsonl';

type Options = {
  /** The JSON report the link check of this build wrote. */
  report: string;
  baseline: string;
  origin: string;
  /**
   * The shards of a split build. Given, the run is a control: it withholds a
   * baseline finding of a page the build reused and has to fail on it.
   */
  withholdReused?: string;
};

function reusedRoutes(shards: string) {
  const reused = new Set<string>();
  for (const part of readdirSync(shards)) {
    const { routes } = JSON.parse(
      readFileSync(join(shards, part, 'part.json'), 'utf8')
    ) as { routes: { route: string; cache?: string }[] };
    for (const { route, cache } of routes)
      if (cache === 'hit') reused.add(route);
  }
  return reused;
}

type Result = { failures: string[]; summary: string };

function compare(options: Options): Result {
  let report: unknown;
  try {
    report = JSON.parse(readFileSync(options.report, 'utf8'));
  } catch (error) {
    throw new Error(
      `No link report to check at ${options.report}: ${(error as Error).message}`
    );
  }
  let baseline = readBaseline(readFileSync(options.baseline, 'utf8'));

  let withheld: LinkFinding[] | undefined;
  if (options.withholdReused) {
    const reused = reusedRoutes(options.withholdReused);
    const { found, fresh } = compareLinks(report, baseline, options.origin);
    const known = found.filter(
      (finding) => reused.has(finding.route) && !fresh.includes(finding)
    );
    withheld = brokenLinkRules.flatMap(
      (rule) => known.find((finding) => finding.rule === rule) ?? []
    );
    if (!withheld.length)
      return {
        failures: [],
        summary:
          'Link check control: no page this build reused carries a baseline finding, so there is nothing to withhold.'
      };
    const lines = new Set(withheld.map(baselineLine));
    baseline = baseline.filter((entry) => !lines.has(baselineLine(entry)));
  }

  const { found, fresh, resolved } = compareLinks(
    report,
    baseline,
    options.origin
  );
  if (withheld) {
    const expected = withheld.map(baselineLine).sort();
    const failed = fresh.map(baselineLine).sort();
    if (JSON.stringify(failed) !== JSON.stringify(expected))
      throw new Error(
        `Link check control: withholding ${expected.join(', ')} from the baseline failed on ${failed.join(', ') || 'nothing'}.`
      );
    return {
      failures: [],
      summary: [
        'Link check control: each finding withheld from the baseline failed the check, on a page this build reused.',
        ...withheld.map(describeFinding)
      ].join('\n')
    };
  }

  const several = fresh.length !== 1;
  if (fresh.length)
    return {
      failures: [
        ...fresh.map(describeFinding),
        `${fresh.length} broken internal link${several ? 's or fragments are' : ' or fragment is'} not in ${baselineName}. Repair ${several ? 'them' : 'it'}; a finding that has to stay is one of these lines in that file:`,
        ...fresh.map(baselineLine)
      ],
      summary: ''
    };
  return {
    failures: [],
    summary: [
      `Link check passed: ${found.length} broken internal links and fragments, each in ${baselineName}.`,
      ...(resolved.length
        ? [
            `${resolved.length} of its lines no longer match a finding and can go:`,
            ...resolved.map(baselineLine)
          ]
        : [])
    ].join('\n')
  };
}

/** A report or a baseline that cannot be read fails like a finding does. */
export function checkLinks(options: Options): Result {
  try {
    return compare(options);
  } catch (error) {
    return { failures: [(error as Error).message], summary: '' };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [flag, shards, ...rest] = process.argv.slice(2);
  if (
    flag !== undefined &&
    (flag !== '--withhold-reused' || !shards || rest.length)
  )
    throw new Error('Usage: check-links.ts [--withhold-reused <shards>]');
  const result = checkLinks({
    report: fileURLToPath(
      new URL(
        '../.cache/link-checker/link-checker-report.json',
        import.meta.url
      )
    ),
    baseline: fileURLToPath(new URL('../link-baseline.jsonl', import.meta.url)),
    origin: 'https://duxt.app',
    withholdReused: shards
  });
  if (result.failures.length) {
    console.error(result.failures.join('\n'));
    process.exitCode = 1;
  } else console.log(result.summary);
}
