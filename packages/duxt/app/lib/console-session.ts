/** The rendered session and the copy button must agree on command lines. */
export function consoleSession(code: string) {
  const lines = code.split(/\r\n?|\n/);
  const commands: string[] = [];
  const output = new Set<number>();
  let continued = false;
  for (const [index, line] of lines.entries()) {
    const prompt = line.startsWith('$ ');
    if (!prompt && !continued) {
      output.add(index);
      continue;
    }

    commands.push(prompt ? line.slice(2) : line);
    // Pairs of backslashes escape each other.
    let end = line.length;
    while (line[end - 1] === '\\') end--;
    continued = (line.length - end) % 2 === 1;
  }
  if (commands.length) return { commands, lines, output };
}

export function codeToCopy(code: string, language?: string): string {
  if (language !== 'console') return code;
  return consoleSession(code)?.commands.join('\n') ?? code;
}
