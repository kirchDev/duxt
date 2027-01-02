import { defineCommand, renderUsage } from 'citty';
import type { ArgsDef, CommandDef } from 'citty';
import type { ContentPackOptions, ContentPackResult } from './content-pack';
import { duxtReportOutput } from './report';
import type { DuxtReport, DuxtReportFormat, DuxtReportOptions } from './report';

/**
 * The `duxt` command line, as a function of its arguments.
 *
 * NOT citty's `runMain`, and that is the design rather than an oversight. Its
 * entry point reads `process.argv`, prints to the console and exits the
 * process, which makes every question worth asking here — what did it print,
 * what did it exit with, did it touch the site at all — unaskable from a test.
 * So citty is used for the two things it is genuinely good at, holding the
 * command tree and rendering usage out of it, and the dispatch is ours.
 *
 * The other half of the design is that NOTHING here reads the site. The report
 * arrives through a loader the caller passes in, so every path that prints
 * usage answers before a config or a parse cache is touched — which is the
 * point of a `--help` on a command whose reader has, by definition, not got a
 * working site yet.
 */
export interface DuxtCliResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/** How the command gets its data — a seam, so help never needs a built site. */
export type DuxtReportLoader = (
  options?: DuxtReportOptions
) => DuxtReport | Promise<DuxtReport>;

/**
 * `2` is the command line, `1` is the documentation.
 *
 * Conflating them is what makes a report command unusable in CI: a pipeline
 * that treats every non-zero exit as "the docs are broken" reports a typo in
 * its own script as a documentation failure, and the person who wrote the
 * script is not the person who gets paged.
 */
const USAGE_ERROR = 2;

/* -------------------------------------------------------------------------- */
/* The command tree                                                            */
/* -------------------------------------------------------------------------- */

const help = {
  type: 'boolean',
  alias: 'h',
  description: 'Show this help.'
} as const;

const reportCommand = defineCommand({
  meta: {
    name: 'report',
    description:
      'Print what your sources became, and what is wrong with them, as Markdown.'
  },
  args: {
    json: {
      type: 'boolean',
      description: 'Print the same data unrendered, as JSON.'
    },
    help
  }
});

const packCommand = defineCommand({
  meta: {
    name: 'content pack',
    description: 'Pack content without bundling the app.'
  },
  args: {
    publish: {
      type: 'string',
      description:
        'Publish hash-named bundles and atomically replace current (default .output/duxt-content).'
    },
    expect: {
      type: 'string',
      description: 'Require compatibility with the app artefact at this path.'
    },
    help
  }
});
const contentCommand = defineCommand({
  meta: {
    name: 'content',
    description: 'Build immutable documentation bundles.'
  },
  args: { help },
  subCommands: { pack: packCommand }
});

const plan = {
  type: 'string',
  description: 'Directory containing the route inventory and source snapshot.'
} as const;
const output = { type: 'string', description: 'Directory to write.' } as const;
const inventoryCommand = defineCommand({
  meta: {
    name: 'prerender inventory',
    description: 'Resolve the site and plan its prerender routes.'
  },
  args: {
    plan,
    parts: {
      type: 'string',
      description: 'Auto size or fix the shard count (1–256).'
    },
    'minutes-per-shard': {
      type: 'string',
      description: 'Target aggregate render minutes for automatic sizing.'
    },
    'pages-per-shard': {
      type: 'string',
      description: 'Target pages for automatic sizing without render timings.'
    },
    'max-parts': {
      type: 'string',
      description: 'Maximum automatically selected shard count (1–256).'
    },
    help
  }
});
const renderCommand = defineCommand({
  meta: {
    name: 'prerender render',
    description: 'Render one shard of a planned site.'
  },
  args: {
    plan,
    shard: { type: 'string', description: 'One-based shard, for example 2/8.' },
    output,
    help
  }
});
const assembleCommand = defineCommand({
  meta: {
    name: 'prerender assemble',
    description: 'Validate the shards and assemble the site.'
  },
  args: {
    plan,
    shards: {
      type: 'string',
      description: 'Directory containing all numbered shards.'
    },
    'wait-for-shards': {
      type: 'string',
      description:
        'Start building now and wait up to this many seconds for the complete shard directory to appear.'
    },
    output,
    help
  }
});
const prerenderCommand = defineCommand({
  meta: {
    name: 'prerender',
    description: 'Prerender a site across isolated jobs.'
  },
  args: { help },
  subCommands: {
    inventory: inventoryCommand,
    render: renderCommand,
    assemble: assembleCommand
  }
});

const rootCommand = defineCommand({
  meta: {
    name: 'duxt',
    description: 'The duxt documentation layer, from the command line.'
  },
  args: { help },
  subCommands: {
    report: reportCommand,
    content: contentCommand,
    prerender: prerenderCommand
  }
});

/**
 * What the usage citty renders from the tree above cannot say.
 *
 * citty renders a command's arguments; it has no section for the two facts
 * that actually stop somebody — what an exit code meant, and why the report is
 * empty on a site nobody has built. Both are the reason this command grew a
 * `--help` at all, so they are appended here rather than left to the README,
 * which is exactly where the reader of this text has already failed to look.
 */
const REPORT_NOTES = `EXIT CODES

  0  the documentation has no errors — warnings and translation notes
     are what a source going stale looks like, and do not fail
  1  the report found errors in the documentation
  2  the command line could not be understood

THE PARSE CACHE

  The pages come from Content's parse cache, so the site has to have been
  parsed once: run \`nuxt build\` or \`nuxt dev\` first. Without it the sources,
  the collections and the redirects are still printed, and everything that
  needs pages is reported as missing rather than as empty.
`;

const usage = async (command: CommandDef, notes = ''): Promise<string> => {
  const rendered = await renderUsage(
    command,
    command === rootCommand ? undefined : rootCommand
  );

  return notes ? `${rendered}\n\n${notes}` : rendered;
};

/* -------------------------------------------------------------------------- */
/* Reading the command line                                                    */
/* -------------------------------------------------------------------------- */

const toArray = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/**
 * Every spelling a command accepts, mapped to the one it means.
 *
 * Read off the command tree rather than written out a second time: the usage
 * a reader is shown and the options the parser accepts are then the same list
 * by construction, and cannot drift into a flag that is documented but refused
 * or — the worse direction — accepted but undocumented.
 */
function spellings(command: CommandDef): Map<string, string> {
  const declared = (command.args ?? {}) as ArgsDef;
  const found = new Map<string, string>();

  for (const [name, definition] of Object.entries(declared)) {
    found.set(`--${name}`, name);
    for (const alias of toArray(
      (definition as { alias?: string | string[] }).alias
    )) {
      found.set(`-${alias}`, name);
    }
  }

  return found;
}

/**
 * The flags an invocation set, or the first thing wrong with it.
 *
 * Strict on purpose, and the strictness is the feature: citty — like every
 * other argument parser in this family — collects what it does not recognise
 * rather than refusing it, so `--jsno` parsed, was ignored, and the command
 * printed a confident Markdown report that was not the one that had been asked
 * for. An option that does nothing has to say so.
 */
function readOptions(
  tokens: string[],
  command: CommandDef
): { flags: Set<string> } | { diagnostic: string } {
  const accepted = spellings(command);
  const flags = new Set<string>();

  for (const token of tokens) {
    if (!token.startsWith('-') || token === '-') {
      return { diagnostic: `Unexpected argument '${token}'.` };
    }

    // `--json=true` on a flag that carries no value is not a spelling of
    // `--json`; it is somebody expecting a different option to exist.
    const [spelling, ...value] = token.split('=');
    const name = accepted.get(spelling!);

    if (!name) return { diagnostic: `Unknown option '${spelling}'.` };
    if (value.length) {
      return { diagnostic: `Option '${spelling}' takes no value.` };
    }
    if (flags.has(name)) {
      return { diagnostic: `Duplicate option '${spelling}'.` };
    }

    flags.add(name);
  }

  return { flags };
}

const refuse = async (
  diagnostic: string,
  command: CommandDef
): Promise<DuxtCliResult> => {
  const commandName = command.meta?.name;
  const name = command === rootCommand ? 'duxt' : `duxt ${commandName}`;

  return {
    stdout: '',
    // The diagnostic, not the usage. A wall of text under a one-line mistake
    // buries the line that says what the mistake was, and the reader is one
    // documented keystroke away from the wall if they want it.
    stderr: `${diagnostic}\nRun \`${name} --help\` to see what it takes.`,
    exitCode: USAGE_ERROR
  };
};

/* -------------------------------------------------------------------------- */
/* The command                                                                 */
/* -------------------------------------------------------------------------- */

export async function runDuxtCli(
  argv: string[],
  load: DuxtReportLoader,
  pack?: (options: ContentPackOptions) => Promise<ContentPackResult>,
  prerender?: (options: DuxtPrerenderCommand) => Promise<void>
): Promise<DuxtCliResult> {
  const [name] = argv;
  if (name === 'content') return runContentCli(argv.slice(1), pack);
  if (name === 'prerender') return runPrerenderCli(argv.slice(1), prerender);

  if (name !== undefined && !name.startsWith('-') && name !== 'report') {
    return refuse(`Unknown command '${name}'.`, rootCommand);
  }

  const command = name === 'report' ? reportCommand : rootCommand;
  const read = readOptions(name === 'report' ? argv.slice(1) : argv, command);

  if ('diagnostic' in read) return refuse(read.diagnostic, command);

  // Before `--help` is acted on rather than after: an invocation has to be
  // well formed before anything is done with it, and `--json --help` asks for
  // two different outputs at once. Silently dropping one of them is the
  // behaviour this command was reported for.
  if (read.flags.has('help') && read.flags.size > 1) {
    return refuse(`'--help' cannot be combined with another option.`, command);
  }

  if (command === rootCommand) {
    // Bare `duxt` prints usage rather than an error: a command run with no
    // arguments at all is somebody asking what it does.
    return { stdout: await usage(rootCommand), stderr: '', exitCode: 0 };
  }

  if (read.flags.has('help')) {
    return {
      stdout: await usage(reportCommand, REPORT_NOTES),
      stderr: '',
      exitCode: 0
    };
  }

  const format: DuxtReportFormat = read.flags.has('json') ? 'json' : 'markdown';
  const { output, exitCode } = duxtReportOutput(await load(), format);

  return { stdout: output, stderr: '', exitCode };
}

export type DuxtPrerenderCommand =
  | {
      operation: 'inventory';
      plan: string;
      parts: number | 'auto';
      minutesPerShard?: number;
      pagesPerShard?: number;
      maxParts?: number;
    }
  | {
      operation: 'render';
      plan: string;
      part: number;
      parts: number;
      output: string;
    }
  | {
      operation: 'assemble';
      plan: string;
      shards: string;
      output: string;
      waitForShards?: number;
    };

async function runPrerenderCli(
  argv: string[],
  run?: (options: DuxtPrerenderCommand) => Promise<void>
): Promise<DuxtCliResult> {
  const [operation, ...args] = argv;
  if (!operation || operation === '--help' || operation === '-h') {
    if (args.length)
      return refuse('Unexpected arguments after help.', prerenderCommand);
    return { stdout: await usage(prerenderCommand), stderr: '', exitCode: 0 };
  }
  const command =
    prerenderCommand.subCommands[
      operation as keyof typeof prerenderCommand.subCommands
    ];
  if (!Object.hasOwn(prerenderCommand.subCommands, operation) || !command)
    return refuse(`Unknown command '${operation}'.`, prerenderCommand);
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h'))
    return { stdout: await usage(command), stderr: '', exitCode: 0 };

  const accepted = spellings(command);
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const spelling = args[index]!;
    const name = accepted.get(spelling);
    const value = args[index + 1];
    if (!name || name === 'help')
      return refuse(`Unexpected option '${spelling}'.`, command);
    if (!value || value.startsWith('-'))
      return refuse(`Option '${spelling}' requires a value.`, command);
    if (options.has(name))
      return refuse(`Duplicate option '${spelling}'.`, command);
    options.set(name, value);
  }
  const required =
    operation === 'inventory'
      ? ['plan', 'parts']
      : operation === 'render'
        ? ['plan', 'shard', 'output']
        : ['plan', 'shards', 'output'];
  for (const name of required) {
    if (!options.has(name))
      return refuse(`Missing option '--${name}'.`, command);
  }

  const planPath = options.get('plan')!;
  const outputPath = options.get('output')!;
  let request: DuxtPrerenderCommand;
  if (operation === 'inventory') {
    const raw = options.get('parts')!;
    const parts = raw === 'auto' ? raw : parsePositiveInteger(raw);
    if (!parts || (parts !== 'auto' && parts > 256))
      return refuse(
        '--parts must be auto or an integer from 1 to 256.',
        command
      );
    request = { operation, plan: planPath, parts };
    const minutes = options.get('minutes-per-shard');
    if (minutes !== undefined) {
      const value = Number(minutes);
      if (
        !/^\d+(?:\.\d+)?$/.test(minutes) ||
        value <= 0 ||
        !Number.isSafeInteger(Math.round(value * 60_000)) ||
        value * 60_000 < 1
      )
        return refuse(
          '--minutes-per-shard must be a positive decimal of at least one millisecond.',
          command
        );
      request.minutesPerShard = value;
    }
    const pages = options.get('pages-per-shard');
    if (pages !== undefined) {
      const value = parsePositiveInteger(pages);
      if (!value)
        return refuse('--pages-per-shard must be a positive integer.', command);
      request.pagesPerShard = value;
    }
    const maximum = options.get('max-parts');
    if (maximum !== undefined) {
      const value = parsePositiveInteger(maximum);
      if (!value || value > 256)
        return refuse('--max-parts must be an integer from 1 to 256.', command);
      request.maxParts = value;
    }
  } else if (operation === 'render') {
    const segments = options.get('shard')!.split('/');
    const part = parsePositiveInteger(segments[0]!);
    const parts = parsePositiveInteger(segments[1] ?? '');
    if (segments.length !== 2 || !part || !parts || part > parts)
      return refuse('--shard must be one-based, for example 2/8.', command);
    request = { operation, plan: planPath, output: outputPath, part, parts };
  } else {
    request = {
      operation: 'assemble',
      plan: planPath,
      output: outputPath,
      shards: options.get('shards')!
    };
    const wait = options.get('wait-for-shards');
    if (wait !== undefined) {
      const seconds = parsePositiveInteger(wait);
      if (!seconds || !Number.isSafeInteger(seconds * 1000))
        return refuse(
          '--wait-for-shards must be a positive integer in seconds.',
          command
        );
      request.waitForShards = seconds;
    }
  }

  try {
    if (!run) throw new Error('Split prerender is unavailable.');
    await run(request);
    return { stdout: '', stderr: '', exitCode: 0 };
  } catch (error) {
    return {
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
      exitCode: 1
    };
  }
}

function parsePositiveInteger(value: string) {
  if (!/^[1-9]\d*$/.test(value)) return;
  const number = Number(value);
  if (Number.isSafeInteger(number)) return number;
}

async function runContentCli(
  argv: string[],
  pack?: (options: ContentPackOptions) => Promise<ContentPackResult>
): Promise<DuxtCliResult> {
  if (
    !argv.length ||
    (argv.length === 1 && ['--help', '-h'].includes(argv[0]!))
  )
    return { stdout: await usage(contentCommand), stderr: '', exitCode: 0 };
  if (argv[0] !== 'pack')
    return refuse(`Unknown command '${argv[0]}'.`, contentCommand);
  const options: ContentPackOptions = {};
  const seen = new Set<string>();
  for (let index = 1; index < argv.length; index++) {
    const token = argv[index]!;
    const [spelling, ...inline] = token.split('=');
    const name = spellings(packCommand).get(spelling!);
    if (!name) return refuse(`Unknown option '${spelling}'.`, packCommand);
    if (seen.has(name))
      return refuse(`Duplicate option '${spelling}'.`, packCommand);
    seen.add(name);
    if (name === 'help') {
      if (inline.length)
        return refuse(`Option '${spelling}' takes no value.`, packCommand);
      continue;
    }
    const value = inline.length ? inline.join('=') : argv[++index];
    if (!value || value.startsWith('-'))
      return refuse(`Option '${spelling}' requires a path.`, packCommand);
    options[name as 'publish' | 'expect'] = value;
  }
  if (seen.has('help')) {
    if (seen.size > 1)
      return refuse(
        `'--help' cannot be combined with another option.`,
        packCommand
      );
    return {
      stdout: await usage(
        packCommand,
        'EXIT CODES\n\n  0  bundle published\n  1  content or compatibility failure\n  2  command line could not be understood'
      ),
      stderr: '',
      exitCode: 0
    };
  }
  try {
    if (!pack) throw new Error('Content packer is unavailable.');
    const result = await pack(options);
    return {
      stdout: `Bundle: ${result.directory}\nCompatibility: ${result.compatHash}`,
      stderr: '',
      exitCode: 0
    };
  } catch (error) {
    return {
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
      exitCode: 1
    };
  }
}
