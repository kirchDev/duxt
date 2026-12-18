import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import {
  showSince,
  sinceVersion
} from '../../../packages/duxt/app/utils/since';

const docs = join(import.meta.dirname, '../../../docs');
const require = createRequire(
  new URL('../../../packages/duxt/package.json', import.meta.url)
);
const contentRequire = createRequire(require.resolve('@nuxt/content'));
const { createMarkdownParser } = await import(
  pathToFileURL(
    join(dirname(contentRequire.resolve('@nuxtjs/mdc')), 'runtime/index.js')
  ).href
);
const parseMarkdown = await createMarkdownParser({
  highlight: false,
  toc: false
});

type MarkdownNode = {
  tag?: string;
  props?: Record<string, unknown>;
  children?: MarkdownNode[];
};

type Mark = { version: string; scope: string };

function marksIn(node: MarkdownNode): string[] {
  if (node.tag === 'since' && typeof node.props?.version === 'string') {
    return [node.props.version];
  }
  return node.children?.flatMap(marksIn) ?? [];
}

async function redundantBadges(markdown: string) {
  const { data, body } = await parseMarkdown(markdown.replace(/\r\n/g, '\n'));
  const page =
    typeof data.since === 'string'
      ? { version: data.since, scope: 'the page' }
      : undefined;
  const redundant: string[] = [];

  function record(version: string, enclosing?: Mark) {
    if (
      !enclosing ||
      showSince(version, sinceVersion(enclosing.version), true, 'release')
    ) {
      return false;
    }
    redundant.push(
      `${version} must be newer than ${enclosing.version} on ${enclosing.scope}`
    );
    return true;
  }

  function visit(nodes: MarkdownNode[], parent?: Mark) {
    const headings: { level: number; mark: Mark }[] = [];
    for (const node of nodes) {
      const heading = /^h([1-6])$/.exec(node.tag ?? '');
      if (heading) {
        const level = Number(heading[1]);
        while (headings.length && headings.at(-1)!.level >= level)
          headings.pop();
        const enclosing = headings.at(-1)?.mark ?? parent;
        let mark: Mark | undefined;
        for (const version of marksIn(node)) {
          if (
            !record(version, enclosing) &&
            sinceVersion(version) &&
            showSince(version, sinceVersion(mark?.version), true, 'release')
          ) {
            mark = { version, scope: `#${node.props?.id}` };
          }
        }
        if (mark) headings.push({ level, mark });
      } else {
        const enclosing = headings.at(-1)?.mark ?? parent;
        if (node.tag === 'since') {
          for (const version of marksIn(node)) record(version, enclosing);
        } else if (node.children) {
          visit(node.children, enclosing);
        }
      }
    }
  }

  visit(body.children, page);
  return redundant;
}

test(
  'since badges in the documentation are newer than their enclosing page or heading',
  { timeout: 30_000 },
  async () => {
    const errors: string[] = [];
    for (const file of readdirSync(docs, {
      recursive: true,
      encoding: 'utf8'
    })) {
      if (!file.endsWith('.md')) continue;
      const markdown = readFileSync(join(docs, file), 'utf8');
      if (!markdown.includes(':since')) continue;
      for (const error of await redundantBadges(markdown)) {
        errors.push(`${file}: ${error}`);
      }
    }
    expect(errors).toEqual([]);
  }
);

test('since validation follows heading scope through tables and lists and skips code examples', async () => {
  const markdown = `---
since: v1.2.0
---

## New section :since{version="v1.10.0"}

### New subsection :since{version="v1.9.0"}

| Feature |
| --- |
| Retries :since{version="v1.10.0"} |

- Timeouts :since{version="v1.10.1"}

## Sibling section

- Receipts :since{version="v1.2.0"}
- Streaming :since{version="v1.3.0"}

\`:since{version="v1.0.0"}\`

\`\`\`mdc
## Example :since{version="v1.0.0"}
\`\`\`
`;
  expect(await redundantBadges(markdown)).toEqual([
    'v1.9.0 must be newer than v1.10.0 on #new-section',
    'v1.10.0 must be newer than v1.10.0 on #new-section',
    'v1.2.0 must be newer than v1.2.0 on the page'
  ]);
});
