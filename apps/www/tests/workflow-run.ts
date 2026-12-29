/**
 * Evaluates the GitHub Actions expressions of a parsed workflow, so a test can
 * ask what an event runs instead of matching the text of a condition.
 */

export type Context = Record<string, unknown>;
type Functions = Record<string, (...args: unknown[]) => unknown>;

export interface Job {
  name?: string;
  needs?: string | string[];
  if?: string;
  steps: Step[];
}

export interface Step {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

const token =
  /\s*(?:('(?:[^']|'')*')|(\d+(?:\.\d+)?)|([A-Za-z_][\w-]*)|(&&|\|\||==|!=|[!()[\],.]))/y;

const truthy = (value: unknown) =>
  !(value === undefined || value === null || value === '' || !value);

const number = (value: unknown) =>
  value === undefined || value === null
    ? 0
    : typeof value === 'object'
      ? Number.NaN
      : Number(value);

/** `==` compares strings without case and other mixed types as numbers. */
function equal(left: unknown, right: unknown) {
  if (typeof left === 'string' && typeof right === 'string')
    return left.toLowerCase() === right.toLowerCase();
  if (typeof left === 'object' && left !== null) return left === right;
  return number(left) === number(right);
}

const text = (value: unknown) =>
  value === undefined || value === null
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);

const builtins: Functions = {
  format: (template, ...values) =>
    text(template).replace(/\{(\d+)\}/g, (_, index) => text(values[+index])),
  fromJSON: (value) => JSON.parse(text(value)),
  toJSON: (value) => JSON.stringify(value ?? null)
};

export function evaluate(
  source: string,
  context: Context,
  functions: Functions = {}
): unknown {
  const tokens: string[] = [];
  token.lastIndex = 0;
  while (source.slice(token.lastIndex).trim()) {
    const at = token.lastIndex;
    const match = token.exec(source);
    if (!match) throw new Error(`Cannot read "${source.slice(at)}"`);
    tokens.push(match[0].trim());
  }
  const known = { ...builtins, ...functions };
  const take = (expected?: string) => {
    const next = tokens.shift();
    if (next === undefined || (expected && next !== expected))
      throw new Error(`Expected ${expected ?? 'a value'} in "${source}"`);
    return next;
  };

  function primary(): unknown {
    const next = take();
    if (next === '!') return !truthy(primary());
    if (next === '(') {
      const value = or();
      take(')');
      return value;
    }
    if (next.startsWith("'")) return next.slice(1, -1).replaceAll("''", "'");
    if (/^\d/.test(next)) return Number(next);
    if (next === 'true' || next === 'false') return next === 'true';
    if (next === 'null') return null;
    let value: unknown;
    if (tokens[0] === '(') {
      take('(');
      const args: unknown[] = [];
      while (tokens[0] !== ')') {
        args.push(or());
        if (tokens[0] === ',') take(',');
      }
      take(')');
      if (!known[next]) throw new Error(`Unknown function ${next}`);
      value = known[next](...args);
    } else {
      if (!(next in context)) throw new Error(`Unknown context ${next}`);
      value = context[next];
    }
    while (tokens[0] === '.' || tokens[0] === '[') {
      const indexed = take() === '[';
      const key = indexed ? text(or()) : take();
      if (indexed) take(']');
      value = (value as Record<string, unknown> | null | undefined)?.[key];
    }
    return value;
  }
  function comparison(): unknown {
    let left = primary();
    while (tokens[0] === '==' || tokens[0] === '!=') {
      const same = take() === '==';
      left = equal(left, primary()) === same;
    }
    return left;
  }
  function and(): unknown {
    let left = comparison();
    while (tokens[0] === '&&') {
      take();
      const right = comparison();
      left = truthy(left) ? right : left;
    }
    return left;
  }
  function or(): unknown {
    let left = and();
    while (tokens[0] === '||') {
      take();
      const right = and();
      left = truthy(left) ? left : right;
    }
    return left;
  }

  const value = or();
  if (tokens.length) throw new Error(`Unread "${tokens[0]}" in "${source}"`);
  return value;
}

/** A workflow value: literal text with any `${{ }}` in it replaced. */
export const render = (value: unknown, context: Context) =>
  text(value).replace(/\$\{\{([\s\S]*?)\}\}/g, (_, source: string) =>
    text(evaluate(source, context))
  );

/** An `if:`, with the `success()` GitHub adds when it calls no status function. */
export function applies(
  condition: string | undefined,
  context: Context,
  succeeded = true
) {
  const source = (condition ?? 'success()').replace(
    /^\s*\$\{\{([\s\S]*)\}\}\s*$/,
    '$1'
  );
  const implicit = !/\b(?:success|failure|cancelled|always)\(\)/.test(source);
  return (
    (!implicit || succeeded) &&
    truthy(
      evaluate(source, context, {
        success: () => succeeded,
        failure: () => !succeeded,
        cancelled: () => false,
        always: () => true
      })
    )
  );
}

/**
 * Walks the jobs in order. A job whose `if:` holds ends with the result given
 * in `results`, or succeeds.
 */
export function runJobs(
  jobs: Record<string, Job>,
  context: Context,
  outputs: Record<string, Record<string, string>> = {},
  results: Record<string, string> = {}
) {
  const needs: Record<
    string,
    { result: string; outputs: Record<string, string> }
  > = {};
  const ancestors: Record<string, string[]> = {};
  for (const [name, job] of Object.entries(jobs)) {
    const direct = [job.needs ?? []].flat();
    ancestors[name] = direct.flatMap((need) => [need, ...ancestors[need]!]);
    const visible = Object.fromEntries(
      direct.map((need) => [need, needs[need]!])
    );
    const run = applies(
      job.if,
      { ...context, needs: visible },
      ancestors[name].every((need) => needs[need]!.result === 'success')
    );
    needs[name] = {
      result: run ? (results[name] ?? 'success') : 'skipped',
      outputs: run ? (outputs[name] ?? {}) : {}
    };
  }
  return needs;
}
