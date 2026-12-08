const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const ATTRIBUTE = /(?:^|\s):?([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"'}]+))/g;

export interface MdcBlock {
  indent: string;
  name: string;
  /** What stands between the braces, as written. */
  attributes: string;
  /** The lines between the opening and the closing one. */
  lines: string[];
}

/**
 * Replace `::name` blocks in Markdown, for a reader who gets the source. A
 * block inside a code fence is an example and stays as written, and so does
 * one without its closing line or for which `replace` returns nothing.
 */
export function replaceMdcBlocks(
  markdown: string,
  names: readonly string[],
  replace: (block: MdcBlock) => string[] | undefined
): string {
  const open = new RegExp(
    `^(\\s*)(:{2,})(${names.join('|')})(?:\\{(.*)\\})?\\s*$`
  );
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

    const match = open.exec(line);
    const end = match
      ? lines.findIndex(
          (candidate, at) => at > index && candidate.trim() === match[2]
        )
      : -1;
    const replaced =
      match && end >= 0
        ? replace({
            indent: match[1]!,
            name: match[3]!,
            attributes: match[4] ?? '',
            lines: lines.slice(index + 1, end)
          })
        : undefined;
    if (!replaced) {
      result.push(line);
      continue;
    }

    result.push(...replaced);
    index = end;
  }

  return result.join('\n');
}

/** The attributes between a block's braces, by name. */
export function mdcAttributes(written: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const [, name, double, single, bare] of written.matchAll(ATTRIBUTE))
    attributes[name!] = double ?? single ?? bare ?? '';
  return attributes;
}

/** Text that is safe between the brackets of a Markdown link. */
export const linkText = (value: string) => value.replace(/[\\[\]]/g, '\\$&');
