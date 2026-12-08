import { terminalSpans, type TerminalSpan } from './terminal-ansi';

/** One line on the screen: a prompt with its command, or output. */
export interface TerminalLine {
  prompt?: string;
  command?: string;
  spans?: TerminalSpan[];
}

/** One moment: the first `done` finished lines, and the ones still changing. */
export interface TerminalFrame {
  done: number;
  live: TerminalLine[];
  /** How long it stays, in milliseconds. */
  delay: number;
}

export interface TerminalTimeline {
  /** The finished session. */
  lines: TerminalLine[];
  frames: TerminalFrame[];
  /** The most the playback ever needs, so a window can hold it from the start. */
  rows: number;
  columns: number;
}

const PROMPT = '$';
const TYPING = 45;
/** A long command is typed faster rather than for longer. */
const TYPING_LIMIT = 1800;

const CYAN = { color: 'cyan' } as const;

const text = (value: unknown) =>
  value === undefined || value === null ? '' : String(value);
const list = (value: unknown) =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(text);
const output = (value: unknown): TerminalLine[] =>
  terminalSpans(text(value).replace(/\n$/, '')).map((spans) => ({ spans }));

const question = (message: string, rest = ''): TerminalLine => ({
  spans: [
    { text: '? ', ...CYAN },
    { text: message, bold: true },
    ...(rest ? [{ text: ` ${rest}`, color: 'gray' } as const] : [])
  ]
});
const answered = (message: string, answer: string): TerminalLine => ({
  spans: [
    { text: '✔ ', color: 'green' },
    { text: message, bold: true },
    ...(answer ? [{ text: ` ${answer}`, ...CYAN }] : [])
  ]
});

function choices(
  message: string,
  options: string[],
  pointer: number,
  ticked?: ReadonlySet<number>
): TerminalLine[] {
  return [
    question(message),
    ...options.map((option, index) => {
      const style = index === pointer ? CYAN : {};
      const tick = ticked ? (ticked.has(index) ? '◉ ' : '◯ ') : '';
      return {
        spans: [
          {
            text: `${index === pointer ? '❯' : ' '} ${tick}${option}`,
            ...style
          }
        ]
      };
    })
  ];
}

/** What a line says, without colours. */
export const terminalLineText = (line: TerminalLine): string =>
  line.spans
    ? line.spans.map((span) => span.text).join('')
    : [line.prompt, line.command].filter(Boolean).join(' ');

/**
 * Written steps as timed frames. `delay` is the pause after a step; for
 * `frames`, `select` and `multiselect` it is the time each change stays.
 *
 * Takes plain objects: the steps of a Markdown page are YAML nobody typechecks,
 * so a number is read as text and an unknown step is skipped.
 */
export function terminalTimeline(steps: readonly unknown[]): TerminalTimeline {
  const lines: TerminalLine[] = [];
  const frames: TerminalFrame[] = [];
  let prompt = PROMPT;
  /** A prompt nobody has typed a command at yet. */
  let idle = false;

  const show = (live: TerminalLine[], delay: number) =>
    frames.push({ done: lines.length, live, delay });
  const commit = (added: TerminalLine[], delay: number) => {
    lines.push(...added);
    show([], delay);
  };

  for (const entry of steps) {
    if (!entry || typeof entry !== 'object') continue;
    const step = entry as Record<string, unknown>;
    const given = Number(step.delay ?? Number.NaN);
    const pause = (fallback: number) => (given >= 0 ? given : fallback);

    if (step.prompt !== undefined) {
      prompt = text(step.prompt);
      idle = true;
      show([{ prompt, command: '' }], pause(600));
      continue;
    }

    if (step.command !== undefined) {
      const command = text(step.command).trimEnd();
      const letters = [...command];
      const typing = Math.min(TYPING, TYPING_LIMIT / letters.length);
      if (!idle) show([{ prompt, command: '' }], 400);
      for (let end = 1; end <= letters.length; end++)
        show([{ prompt, command: letters.slice(0, end).join('') }], typing);
      commit([{ prompt, command }], pause(500));
    } else if (step.output !== undefined) {
      commit(output(step.output), pause(900));
    } else if (step.frames !== undefined) {
      const blocks = list(step.frames);
      if (!blocks.length) continue;
      for (const block of blocks.slice(0, -1)) show(output(block), pause(600));
      commit(output(blocks.at(-1)), pause(600));
    } else if (step.confirm !== undefined) {
      const message = text(step.confirm);
      const answer = step.answer ?? true;
      const plain = typeof answer === 'boolean';
      show([question(message, plain ? '(Y/n)' : '')], 900);
      commit(
        [answered(message, plain ? (answer ? 'Yes' : 'No') : text(answer))],
        pause(600)
      );
    } else if (step.select !== undefined) {
      const message = text(step.message);
      const options = list(step.select);
      const picked = Math.max(0, options.indexOf(text(step.pick)));
      for (let pointer = 0; pointer <= picked; pointer++)
        show(choices(message, options, pointer), pause(400));
      commit([answered(message, options[picked] ?? '')], pause(600));
    } else if (step.multiselect !== undefined) {
      const message = text(step.message);
      const options = list(step.multiselect);
      const wanted = new Set(list(step.pick));
      const ticked = new Set<number>();
      const last = options.findLastIndex((option) => wanted.has(option));
      for (let pointer = 0; pointer <= Math.max(0, last); pointer++) {
        show(choices(message, options, pointer, new Set(ticked)), pause(400));
        if (!wanted.has(options[pointer]!)) continue;
        ticked.add(pointer);
        show(choices(message, options, pointer, new Set(ticked)), pause(400));
      }
      commit(
        [answered(message, [...ticked].map((at) => options[at]).join(', '))],
        pause(600)
      );
    } else continue;

    idle = false;
  }

  // A session may end at a prompt: after `cd`, the new one is the result.
  if (idle) commit([{ prompt, command: '' }], 0);

  const height = (some: TerminalLine[]) =>
    some.reduce(
      (sum, line) => sum + terminalLineText(line).split('\n').length,
      0
    );
  const width = (some: TerminalLine[]) =>
    Math.max(
      0,
      ...some.flatMap((line) =>
        terminalLineText(line)
          .split('\n')
          .map((row) => [...row].length)
      )
    );
  const heights = [0];
  for (const line of lines) heights.push(heights.at(-1)! + height([line]));

  return {
    lines,
    frames,
    rows: Math.max(
      heights.at(-1)!,
      ...frames.map(({ done, live }) => heights[done]! + height(live))
    ),
    // One more, for the cursor behind the last letter.
    columns:
      1 + Math.max(width(lines), ...frames.map(({ live }) => width(live)))
  };
}

/**
 * The height of a window that holds nothing but one session. Written steps
 * know theirs; a recording's is in a file nobody has read yet.
 */
export const duxtTerminalHeight = (session: object) =>
  'cast' in session ? '24rem' : 'auto';
