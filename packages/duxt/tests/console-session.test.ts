import { expect, it } from 'vitest';
import { codeToCopy } from '../app/lib/console-session';

it('copies each command and its indented continuations in order', () => {
  const session = [
    'Ready',
    '$ printf "%s" \\',
    '  one \\',
    '  two',
    'onetwo',
    '',
    '$ echo "$HOME"',
    '/home/reader',
    ''
  ].join('\r\n');

  expect(codeToCopy(session, 'console')).toBe(
    ['printf "%s" \\', '  one \\', '  two', 'echo "$HOME"'].join('\n')
  );
});

it('keeps a prompt-free transcript byte for byte', () => {
  const text = ' $ indented\r\n$HOME\r\n$\tvalue\r\nuser $ echo test\r\n';
  expect(codeToCopy(text, 'console')).toBe(text);
});

it.each(['sh', 'bash', 'shellsession', 'text', undefined])(
  'copies every line of a %s fence',
  (language) => {
    const text = '$ pwd\n/home/reader\n';
    expect(codeToCopy(text, language)).toBe(text);
  }
);

it('leaves output after a literal backslash out of the clipboard', () => {
  const session = ['$ echo \\\\', '\\', 'end', '$ pwd', '/home/reader'].join(
    '\n'
  );
  expect(codeToCopy(session, 'console')).toBe(['echo \\\\', 'pwd'].join('\n'));
});
