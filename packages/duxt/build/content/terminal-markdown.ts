import { parse } from 'yaml';
import {
  terminalLineText,
  terminalTimeline
} from '../../app/utils/terminal-timeline';
import { linkText, mdcAttributes, replaceMdcBlocks } from './mdc-blocks';

function properties(body: string[]): Record<string, unknown> {
  const start = body.findIndex((line) => line.trim());
  if (body[start]?.trim() !== '---') return {};
  const end = body.findIndex((line, at) => at > start && line.trim() === '---');
  if (end < 0) return {};

  return (parse(body.slice(start + 1, end).join('\n')) ?? {}) as Record<
    string,
    unknown
  >;
}

/**
 * `::terminal` for a reader who gets the Markdown: written steps as the
 * finished session, a recording as a link to its file.
 */
export function terminalText(markdown: string): string {
  return replaceMdcBlocks(markdown, ['terminal'], (block) => {
    let data: Record<string, unknown>;
    try {
      data = { ...properties(block.lines), ...mdcAttributes(block.attributes) };
      if (typeof data.steps === 'string') data.steps = parse(data.steps);
    } catch {
      return undefined;
    }

    const title = data.title ? String(data.title) : '';
    if (data.cast)
      return [
        `${block.indent}[${linkText(title || String(data.cast))}](${String(data.cast)})`
      ];
    if (!Array.isArray(data.steps)) return undefined;

    const text = terminalTimeline(data.steps)
      .lines.map((line) => terminalLineText(line).trimEnd())
      .join('\n');
    const longest = Math.max(
      2,
      ...(text.match(/`+/g) ?? []).map((run) => run.length)
    );
    const fence = '`'.repeat(longest + 1);

    return [
      `${fence}console${title ? ` [${title}]` : ''}`,
      ...text.split('\n'),
      fence
    ].map((line) => (line ? block.indent + line : line));
  });
}
