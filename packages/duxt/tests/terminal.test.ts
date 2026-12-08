import { describe, expect, it } from 'vitest';
import { resolveDuxtTexts } from '../app/utils/duxt-text';
import { terminalSpans } from '../app/utils/terminal-ansi';
import {
  terminalLineText,
  terminalTimeline,
  type TerminalFrame,
  type TerminalTimeline
} from '../app/utils/terminal-timeline';
import { report, walk } from '../build/cli/validate-report';
import { terminalText } from '../build/content/terminal-markdown';

const ESC = '\u001b';
const session = ({ lines }: TerminalTimeline) => lines.map(terminalLineText);
const screen = (timeline: TerminalTimeline, frame: TerminalFrame) =>
  [...timeline.lines.slice(0, frame.done), ...frame.live].map(terminalLineText);
const screens = (timeline: TerminalTimeline) =>
  timeline.frames.map((frame) => screen(timeline, frame));

describe('terminalSpans', () => {
  it('reads colours and weight, and drops every other sequence', () => {
    expect(
      terminalSpans(
        `${ESC}[1;32mok${ESC}[0m ${ESC}[2Kdone${ESC}]8;;https://x.test${ESC}\\\r`
      )
    ).toEqual([
      [
        { text: 'ok', bold: true, color: 'green' },
        { text: ' ' },
        { text: 'done' }
      ]
    ]);
  });

  it('carries a colour over a line break until it is reset', () => {
    expect(terminalSpans(`${ESC}[31ma\nb${ESC}[39mc`)).toEqual([
      [{ text: 'a', color: 'red' }],
      [{ text: 'b', color: 'red' }, { text: 'c' }]
    ]);
  });

  it('understands an escape character that is written out', () => {
    for (const escape of ['\\e', '\\x1b', '\\033', '\\u001b'])
      expect(terminalSpans(`${escape}[36mhi`)).toEqual([
        [{ text: 'hi', color: 'cyan' }]
      ]);
    expect(terminalSpans('C:\\etc')).toEqual([[{ text: 'C:\\etc' }]]);
  });

  it('maps bright, 256 and exact colours to the palette', () => {
    const color = (code: string) => terminalSpans(`${ESC}[${code}mx`)[0]![0];
    expect(color('91')).toEqual({ text: 'x', color: 'red' });
    expect(color('90')).toEqual({ text: 'x', color: 'gray' });
    expect(color('97')).toEqual({ text: 'x' });
    expect(color('2')).toEqual({ text: 'x', color: 'gray' });
    expect(color('38;5;12')).toEqual({ text: 'x', color: 'blue' });
    expect(color('38;5;46;1')).toEqual({
      text: 'x',
      color: 'green',
      bold: true
    });
    expect(color('38;5;244')).toEqual({ text: 'x', color: 'gray' });
    expect(color('38;2;255;120;0')).toEqual({ text: 'x', color: 'red' });
    expect(color('38;2;250;20;240;4')).toEqual({
      text: 'x',
      color: 'magenta',
      underline: true
    });
    expect(color('30;42')).toEqual({ text: 'x', background: 'green' });
    expect(color('7')).toEqual({ text: 'x', background: 'foreground' });
  });
});

describe('terminalTimeline', () => {
  it('types a command letter by letter', () => {
    const timeline = terminalTimeline([
      { command: 'ls' },
      { output: 'a\nb\n' }
    ]);
    expect(screens(timeline)).toEqual([
      ['$'],
      ['$ l'],
      ['$ ls'],
      ['$ ls'],
      ['$ ls', 'a', 'b']
    ]);
    expect(session(timeline)).toEqual(['$ ls', 'a', 'b']);
  });

  it('changes the prompt, and ends on one only where the session does', () => {
    expect(
      session(
        terminalTimeline([
          { prompt: '~ $' },
          { command: 'cd web' },
          { prompt: '~/web $' }
        ])
      )
    ).toEqual(['~ $ cd web', '~/web $']);
    expect(
      session(
        terminalTimeline([
          { prompt: '~ $' },
          { command: 'pwd' },
          { output: '/' }
        ])
      )
    ).toEqual(['~ $ pwd', '/']);
  });

  it('moves the pointer to the choice and collapses to the answer', () => {
    const timeline = terminalTimeline([
      { message: 'Which?', select: ['a', 'b', 'c'], pick: 'b' }
    ]);
    expect(screens(timeline)).toEqual([
      ['? Which?', '❯ a', '  b', '  c'],
      ['? Which?', '  a', '❯ b', '  c'],
      ['✔ Which? b']
    ]);
    expect(timeline.rows).toBe(4);
  });

  it('ticks several entries one after the other', () => {
    const timeline = terminalTimeline([
      { message: 'More?', multiselect: ['a', 'b', 'c'], pick: ['c', 'a'] }
    ]);
    expect(screens(timeline)).toEqual([
      ['? More?', '❯ ◯ a', '  ◯ b', '  ◯ c'],
      ['? More?', '❯ ◉ a', '  ◯ b', '  ◯ c'],
      ['? More?', '  ◉ a', '❯ ◯ b', '  ◯ c'],
      ['? More?', '  ◉ a', '  ◯ b', '❯ ◯ c'],
      ['? More?', '  ◉ a', '  ◯ b', '❯ ◉ c'],
      ['✔ More? a, c']
    ]);
  });

  it('answers a yes/no question, also in another language', () => {
    expect(screens(terminalTimeline([{ confirm: 'Go?' }]))).toEqual([
      ['? Go? (Y/n)'],
      ['✔ Go? Yes']
    ]);
    expect(
      session(terminalTimeline([{ confirm: 'Go?', answer: false }]))
    ).toEqual(['✔ Go? No']);
    expect(
      screens(terminalTimeline([{ confirm: 'Los?', answer: 'Ja' }]))
    ).toEqual([['? Los?'], ['✔ Los? Ja']]);
  });

  it('replaces one block of text by the next', () => {
    const timeline = terminalTimeline([
      { frames: ['1\n2\n3', 'done'], delay: 250 }
    ]);
    expect(screens(timeline)).toEqual([['1', '2', '3'], ['done']]);
    expect(timeline.frames.map((frame) => frame.delay)).toEqual([250, 250]);
    expect(timeline.rows).toBe(3);
  });

  it('takes `delay` as the pause after a step, zero included', () => {
    const last = (step: object) =>
      terminalTimeline([step]).frames.at(-1)!.delay;
    expect(last({ output: 'x', delay: 0 })).toBe(0);
    expect(last({ output: 'x', delay: '50' })).toBe(50);
    expect(last({ output: 'x' })).toBeGreaterThan(0);
    expect(last({ output: 'x', delay: -1 })).toBe(last({ output: 'x' }));
  });

  it('measures the widest and the tallest moment', () => {
    const timeline = terminalTimeline([
      { command: 'a \\\n  b' },
      { frames: ['a long line', 'x'] }
    ]);
    expect(timeline.rows).toBe(3);
    expect(timeline.columns).toBe('a long line'.length + 1);
  });

  it('survives what YAML may hand it', () => {
    expect(terminalTimeline([])).toMatchObject({ lines: [], frames: [] });
    expect(
      session(
        terminalTimeline([
          null,
          'ls',
          { unknown: 1 },
          { output: 42 },
          { message: 'Port?', select: [80, 443], pick: 443 }
        ])
      )
    ).toEqual(['42', '✔ Port? 443']);
  });
});

it('translates the texts of a session, not its commands', () => {
  const terminal = [
    { prompt: 'key', delay: 5 },
    { command: 'key' },
    { output: { 'en-GB': 'Found', 'de-DE': 'Gefunden' } },
    { output: 'key' },
    {
      message: 'key',
      select: [{ 'en-GB': 'Blue', 'de-DE': 'Blau' }, 'key'],
      pick: 'Blue'
    },
    { message: 'x', multiselect: ['a', 'key'], pick: ['key'] }
  ];
  expect(
    resolveDuxtTexts({ terminal }, 'de-DE', (key) =>
      key === 'key' ? 'Wert' : undefined
    )
  ).toEqual({
    terminal: [
      { prompt: 'key', delay: 5 },
      { command: 'key' },
      { output: 'Gefunden' },
      { output: 'Wert' },
      { message: 'Wert', select: ['Blau', 'Wert'], pick: 'Blau' },
      { message: 'x', multiselect: ['a', 'Wert'], pick: ['Wert'] }
    ]
  });
});

describe('terminalText', () => {
  it('turns written steps into the finished session', () => {
    expect(
      terminalText(
        [
          'Before',
          '',
          '::terminal{title="demo"}',
          '---',
          'steps:',
          '  - command: ls',
          '  - output: |',
          '      \\e[32ma\\e[0m  b',
          '      ```',
          '  - confirm: Go?',
          '---',
          '::',
          '',
          'After'
        ].join('\n')
      )
    ).toBe(
      'Before\n\n````console [demo]\n$ ls\na  b\n```\n✔ Go? Yes\n````\n\nAfter'
    );
    expect(terminalText(`::terminal{:steps='[{"command":"ls"}]'}\n::`)).toBe(
      '```console\n$ ls\n```'
    );
  });

  it('turns a recording into a link with its title', () => {
    expect(
      terminalText('::terminal{cast="/demo.cast" title="A [short] demo"}\n::')
    ).toBe('[A \\[short\\] demo](/demo.cast)');
    expect(
      terminalText('::steps\n:::terminal\n---\ncast: /a.cast\n---\n:::\n::')
    ).toBe('::steps\n[/a.cast](/a.cast)\n::');
  });

  it('leaves an example and a block it cannot read alone', () => {
    for (const markdown of [
      '```mdc\n::terminal{cast="/a.cast"}\n::\n```',
      '::terminal\n---\nsteps: [\n---\n::',
      '::terminal{title="Empty"}\n::'
    ])
      expect(terminalText(markdown)).toBe(markdown);
  });
});

it('warns about a recording without a title', () => {
  const collected = {
    anchors: new Set<string>(),
    links: [],
    commands: [],
    untitled: []
  };
  walk(
    [
      ['terminal', { cast: '/a.cast' }],
      ['terminal', { cast: '/b.cast', title: 'B' }],
      ['terminal', { steps: [] }]
    ],
    collected
  );
  const { warnings } = report(
    [{ collection: 'docs', prefix: '' }],
    [
      {
        collection: 'docs',
        path: '/',
        file: 'index.md',
        title: 'T',
        description: 'D',
        ...collected
      }
    ]
  );
  expect(warnings).toEqual([
    '"index.md": the terminal recording "/a.cast" has no title.'
  ]);
});
