import {
  duxtVideoPageUrl,
  type DuxtVideoProvider
} from '../../app/utils/video-embed';

const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const OPEN = /^(\s*)(:{2,})(youtube|vimeo)(?:\{(.*)\})?\s*$/;
const ATTRIBUTE = /(?:^|\s):?([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"'}]+))/g;
const YAML = /^\s*([\w-]+):\s*(.*?)\s*$/;

const unquote = (value: string) => value.replace(/^(["'])(.*)\1$/, '$2');

/**
 * `::youtube` and `::vimeo` as links, for a reader who gets the Markdown: the
 * block names an id, and only the component knows which URL that is. A block
 * inside a code fence is an example and stays as written.
 */
export function videoLinks(markdown: string): string {
  if (!/::(?:youtube|vimeo)\b/.test(markdown)) return markdown;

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
    const end = open
      ? lines.findIndex(
          (candidate, at) => at > index && candidate.trim() === open[2]
        )
      : -1;
    if (!open || end < 0) {
      result.push(line);
      continue;
    }

    const attributes: Record<string, string> = {};
    for (const line of lines.slice(index + 1, end)) {
      const entry = YAML.exec(line);
      if (entry) attributes[entry[1]!] = unquote(entry[2]!);
    }
    for (const [, name, double, single, bare] of (open[4] ?? '').matchAll(
      ATTRIBUTE
    ))
      attributes[name!] = double ?? single ?? bare ?? '';

    const { id, start, hash } = attributes;
    if (!id) {
      result.push(line);
      continue;
    }

    const provider = open[3] as DuxtVideoProvider;
    const title =
      attributes.title || (provider === 'youtube' ? 'YouTube' : 'Vimeo');
    result.push(
      `${open[1]}[${title.replace(/[\\[\]]/g, '\\$&')}](${duxtVideoPageUrl(provider, { id, start, hash })})`
    );
    index = end;
  }

  return result.join('\n');
}
