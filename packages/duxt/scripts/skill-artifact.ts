import { isUtf8 } from 'node:buffer';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, posix } from 'node:path';
import type { Heading, RootContent } from 'mdast';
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
    } else if (entry.isFile()) {
      const content = readFileSync(join(root, path));
      if (extname(path) === '.md') files.set(path, content.toString('utf8'));
      else if (isUtf8(content))
        checkContributorMentions(path, content.toString('utf8'));
    } else {
      throw new Error(path + ': expected a regular bundled file');
    }
  }
  return files;
}

function headingLabel(heading: Heading): string {
  return Array.from(nodes(heading.children), (child) => {
    if (child.type === 'text' || child.type === 'inlineCode')
      return child.value;
    return child.type === 'image' ? child.alt : '';
  }).join('');
}

function headings(children: RootContent[]): Map<string, Heading> {
  const anchors = new Map<string, Heading>();
  for (const node of children) {
    if (node.type !== 'heading') continue;
    const base = headingLabel(node)
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    let id = base;
    for (let suffix = 1; anchors.has(id); suffix++) id = base + '-' + suffix;
    anchors.set(id, node);
  }
  return anchors;
}

const contributorHeading = '## For contributors';

function checkContributorMentions(file: string, text: string) {
  const tooling = /\b(?:TitusKirch|hc)\b/i.exec(text);
  if (tooling) {
    throw new Error(
      file +
        ': contributor tooling outside ' +
        contributorHeading +
        ': ' +
        tooling[0]
    );
  }
}

function contributorSection(text: string, children: RootContent[]) {
  const markers = children.filter(
    (node) =>
      node.type === 'heading' &&
      node.position &&
      text.slice(node.position.start.offset, node.position.end.offset) ===
        contributorHeading
  );
  if (markers.length > 1) {
    throw new Error(
      'SKILL.md: expected at most one ' + contributorHeading + ' section'
    );
  }
  const start = markers[0]?.position?.start.offset;
  if (start === undefined) return;
  const next = children.find(
    (node) =>
      node.type === 'heading' &&
      node.depth <= 2 &&
      (node.position?.start.offset ?? 0) > start
  );
  return { start, end: next?.position?.start.offset ?? text.length };
}

function words(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

function checkContributorReferences(
  file: string,
  text: string,
  labels: string[]
) {
  // Compare whole words so Markdown formatting, punctuation and wrapping do not hide a title.
  const prose = ' ' + words(text) + ' ';
  if (
    /\bcontributors?(?: only)? (?:section|subsection|heading|notes|instructions)\b/.test(
      prose
    ) ||
    labels.some((label) => prose.includes(' ' + label + ' '))
  ) {
    throw new Error(file + ': consumer text refers to ' + contributorHeading);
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

  const documents = new Map(
    Array.from(files, ([file, text]) => [file, fromMarkdown(text).children])
  );
  const entryDocument = documents.get('SKILL.md')!;
  const section = contributorSection(entry, entryDocument);
  const contributorLabels = section
    ? entryDocument
        .filter(
          (node): node is Heading =>
            node.type === 'heading' &&
            node.position?.start.offset !== undefined &&
            node.position.start.offset >= section.start &&
            node.position.start.offset < section.end
        )
        .map((heading) => words(headingLabel(heading)))
        .filter(Boolean)
    : [];
  for (const [file, children] of documents) {
    const text = files.get(file)!;
    const consumerText =
      file === 'SKILL.md' && section
        ? [text.slice(0, section.start), text.slice(section.end)]
        : [text];
    for (const part of consumerText) checkContributorMentions(file, part);
    for (const node of nodes(children)) {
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
      const targetDocument = documents.get(target);
      if (fragment >= 0 && fragment + 1 < url.length && targetDocument) {
        const anchor = decodeURIComponent(url.slice(fragment + 1));
        const heading = headings(targetDocument).get(anchor);
        if (!heading) {
          throw new Error(file + ': missing bundled anchor ' + url);
        }
        const offset = heading.position?.start.offset;
        if (
          target === 'SKILL.md' &&
          section &&
          offset !== undefined &&
          offset >= section.start &&
          offset < section.end
        ) {
          throw new Error(
            file + ': consumer link enters ' + contributorHeading + ': ' + url
          );
        }
      }
    }
    if (section) {
      for (const part of consumerText)
        checkContributorReferences(file, part, contributorLabels);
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
