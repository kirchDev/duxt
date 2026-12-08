const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const OPEN = /^(\s*)(:{2,})([\w-]+)(?:\{(.*)\})?\s*$/;
const ATTRIBUTE = /(?:^|\s):?([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"'}]+))/g;

export interface MdcBlock {
  name: string;
  /** The ones in braces. */
  attributes: Record<string, string>;
  /** The lines between the opening and the closing one. */
  body: string[];
}

/**
 * Markdown with the named MDC blocks replaced by what `replace` returns, at the
 * block's own indentation. A block it returns nothing for stays, and so does
 * one inside a code fence: that is an example.
 */
export function replaceMdcBlocks(
  markdown: string,
  names: readonly string[],
  replace: (block: MdcBlock) => string | undefined
): string {
  if (!names.some((name) => markdown.includes(`::${name}`))) return markdown;

  const lines = markdown.split('\n');
  const result: string[] = [];
  let fence: string | undefined;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const marker = FENCE.exec(line);
    if (fence) {
      if (marker?.[1]!.startsWith(fence) && !marker[2]!.trim())
        fence = undefined;
      result.push(line);
      continue;
    }
    if (marker) {
      fence = marker[1]!;
      result.push(line);
      continue;
    }

    const open = OPEN.exec(line);
    const end =
      open && names.includes(open[3]!)
        ? lines.findIndex(
            (candidate, at) => at > index && candidate.trim() === open[2]
          )
        : -1;
    if (!open || end < 0) {
      result.push(line);
      continue;
    }

    const attributes: Record<string, string> = {};
    for (const [, name, double, single, bare] of (open[4] ?? '').matchAll(
      ATTRIBUTE
    ))
      attributes[name!] = double ?? single ?? bare ?? '';

    const replacement = replace({
      name: open[3]!,
      attributes,
      body: lines.slice(index + 1, end)
    });
    if (replacement === undefined) {
      result.push(line);
      continue;
    }

    result.push(
      ...replacement.split('\n').map((row) => (row ? open[1] + row : row))
    );
    index = end;
  }

  return result.join('\n');
}

/** Text that is safe between the brackets of a Markdown link. */
export const linkText = (value: string) => value.replace(/[\\[\]]/g, '\\$&');
