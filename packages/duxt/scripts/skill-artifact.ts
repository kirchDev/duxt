import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, posix } from 'node:path';
import type { RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { parse } from 'yaml';

function* nodes(children: RootContent[]): Generator<RootContent> {
  for (const child of children) {
    yield child;
    if ('children' in child) yield* nodes(child.children);
  }
}

function markdownFiles(root: string, dir = ''): Map<string, string> {
  const files = new Map<string, string>();
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const pair of markdownFiles(root, path)) files.set(...pair);
    } else if (entry.isFile() && extname(path) === '.md') {
      files.set(path, readFileSync(join(root, path), 'utf8'));
    } else if (!entry.isFile()) {
      throw new Error(path + ': expected a regular bundled file');
    }
  }
  return files;
}

function headings(text: string): Set<string> {
  const anchors = new Set<string>();
  for (const node of fromMarkdown(text).children) {
    if (node.type !== 'heading') continue;
    const label = Array.from(nodes(node.children), (child) => {
      if (child.type === 'text' || child.type === 'inlineCode')
        return child.value;
      return child.type === 'image' ? child.alt : '';
    }).join('');
    const base = label
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    let id = base;
    for (let suffix = 1; anchors.has(id); suffix++) id = base + '-' + suffix;
    anchors.add(id);
  }
  return anchors;
}

const contributorTool =
  /\b(?:TitusKirch(?:\/[\w-]+| suite)?|hc(?: run)?|launcher)\b/gi;
const toolingInstruction =
  /(?:^|[,;:]\s*|\b(?:first|then|must)\s+|(?<!\b(?:not|never|don['’]t|doesn['’]t)\s)\b(?:needs?|has|have)\s+to\s+)(?:install|require|run|use|launch|invoke|set up)\s+(?:the\s+|an?\s+)?$|\brequires\s+(?:the\s+|an?\s+)?$/i;
const toolingRequirement =
  /^\s+(?:is|are)\s+(?:required|mandatory|a\s+prerequisite)\b(.*)$/i;
const contributorOnly =
  /^\s+(?:only\s+for|for)\s+(?:repository\s+)?contributors(?:\s+to\s+(?:this|the)\s+repository)?(?:\s+only)?\s*[.!?]?$/i;

function requiredTooling(node: RootContent): string | undefined {
  if (
    node.type === 'code' &&
    (!node.lang || /^(?:sh|bash|shell|zsh|console)$/.test(node.lang))
  ) {
    return /^\s*(?:\$\s+)?(hc(?:[ \t]+[^\r\n]*)?)$/m
      .exec(node.value)?.[1]
      .trim();
  }
  if (node.type !== 'paragraph') return;

  const prose = Array.from(nodes(node.children), (child) =>
    child.type === 'text' || child.type === 'inlineCode' ? child.value : ''
  ).join('');
  for (const sentence of prose.split(/[.!?]\s+|\n/)) {
    for (const tool of sentence.matchAll(contributorTool)) {
      const afterTool = sentence.slice(tool.index + tool[0].length);
      const requirement = toolingRequirement.exec(afterTool);
      if (
        toolingInstruction.test(sentence.slice(0, tool.index)) ||
        (requirement && !contributorOnly.test(requirement[1]))
      ) {
        return tool[0];
      }
    }
  }
}

/** Inspect the extracted distribution, including links inside its references. */
export function readSkillArtifact(root: string): Map<string, string> {
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('missing exported skills/duxt directory');
  }
  const files = markdownFiles(root);
  const entry = files.get('SKILL.md');
  if (entry === undefined) throw new Error('missing SKILL.md');
  const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(entry);
  const metadata: unknown = header && parse(header[1]);
  if (
    !metadata ||
    typeof metadata !== 'object' ||
    !('name' in metadata) ||
    metadata.name !== 'duxt' ||
    !('description' in metadata) ||
    typeof metadata.description !== 'string' ||
    !metadata.description.trim()
  ) {
    throw new Error(
      'SKILL.md: expected the name duxt and a non-empty description'
    );
  }

  for (const [file, text] of files) {
    for (const node of nodes(fromMarkdown(text).children)) {
      const tooling = requiredTooling(node);
      if (tooling) {
        throw new Error(file + ': requires contributor tooling: ' + tooling);
      }
      if (
        node.type !== 'link' &&
        node.type !== 'image' &&
        node.type !== 'definition'
      )
        continue;
      const url = node.url;
      if (/^(?:https?:|mailto:|\/\/)/i.test(url)) continue;
      const fragment = url.indexOf('#');
      const path = decodeURIComponent(url.split(/[?#]/, 1)[0]);
      const target = path
        ? posix.normalize(posix.join(posix.dirname(file), path))
        : file;
      if (
        /^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(path) ||
        path.includes('\\') ||
        target === '..' ||
        target.startsWith('../')
      ) {
        throw new Error(file + ': bundled link leaves the skill: ' + url);
      }
      if (!lstatSync(join(root, target), { throwIfNoEntry: false })) {
        throw new Error(file + ': missing bundled link ' + url);
      }
      const text = files.get(target);
      if (fragment >= 0 && fragment + 1 < url.length && text !== undefined) {
        const anchor = decodeURIComponent(url.slice(fragment + 1));
        if (!headings(text).has(anchor)) {
          throw new Error(file + ': missing bundled anchor ' + url);
        }
      }
    }
  }
  return files;
}

/** Validate the example's MDC names against the packed consumer's core wrappers. */
export function checkSkillComponents(
  path: string,
  source: string,
  installed: string
) {
  const available = new Set(
    readdirSync(join(installed, 'app/components/content'))
      .filter((name) => name.endsWith('.vue'))
      .map((name) =>
        name
          .slice(0, -4)
          .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
          .toLowerCase()
      )
  );
  for (const node of nodes(fromMarkdown(source).children)) {
    if (node.type !== 'text' || !node.position) continue;
    const text = source.slice(
      node.position.start.offset,
      node.position.end.offset
    );
    const mdc =
      /^\s*:{2,}([a-z][\w-]*)\b|(?<![\w:\\]):([a-z][\w-]*)(?=$|[\s{[.,;!?])/gm;
    for (const match of text.matchAll(mdc)) {
      const component = match[1] ?? match[2];
      if (!available.has(component)) {
        throw new Error(
          path + ': unsupported MDC component <' + component + '>'
        );
      }
    }
  }
}
