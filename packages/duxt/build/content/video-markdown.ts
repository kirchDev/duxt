import {
  duxtVideoPageUrl,
  type DuxtVideoProvider
} from '../../app/utils/video-embed';
import { replaceMdcBlocks } from './mdc-blocks';

const ATTRIBUTE = /(?:^|\s):?([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"'}]+))/g;
const YAML = /^\s*([\w-]+):\s*(.*?)\s*$/;

const unquote = (value: string) => value.replace(/^(["'])(.*)\1$/, '$2');

/**
 * `::youtube` and `::vimeo` as links, for a reader who gets the Markdown: the
 * block names an id, and only the component knows which URL that is.
 */
export function videoLinks(markdown: string): string {
  return replaceMdcBlocks(markdown, ['youtube', 'vimeo'], (block) => {
    const attributes: Record<string, string> = {};
    for (const line of block.lines) {
      const entry = YAML.exec(line);
      if (entry) attributes[entry[1]!] = unquote(entry[2]!);
    }
    for (const [, name, double, single, bare] of block.attributes.matchAll(
      ATTRIBUTE
    ))
      attributes[name!] = double ?? single ?? bare ?? '';

    const { id, start, hash } = attributes;
    if (!id) return undefined;

    const provider = block.name as DuxtVideoProvider;
    const title =
      attributes.title || (provider === 'youtube' ? 'YouTube' : 'Vimeo');
    return [
      `${block.indent}[${title.replace(/[\\[\]]/g, '\\$&')}](${duxtVideoPageUrl(provider, { id, start, hash })})`
    ];
  });
}
