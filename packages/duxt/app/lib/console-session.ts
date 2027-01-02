/** Shiki and the copy button must agree on which lines belong to a command. */
export function consoleSession(code: string) {
  const commands: string[] = [];
  const output: number[] = [];
  let continued = false;
  for (const [index, line] of code.split(/\r?\n/).entries()) {
    const prompt = line.startsWith('$ ');
    if (!prompt && !continued) {
      output.push(index);
      continue;
    }

    commands.push(prompt ? line.slice(2) : line);
    // Pairs of backslashes escape each other.
    let end = line.length;
    while (line[end - 1] === '\\') end--;
    continued = (line.length - end) % 2 === 1;
  }
  if (commands.length) return { commands, output };
}

export function codeToCopy(code: string, language?: string): string {
  if (language !== 'console') return code;
  return consoleSession(code)?.commands.join('\n') ?? code;
}
