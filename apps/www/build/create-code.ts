import {
  type BundledLanguage,
  bundledLanguages,
  createHighlighter
} from 'shiki';
import {
  type ThemeCode,
  themeCodes
} from '../../../packages/duxt/app/lib/theme-presets';
import {
  duxtPackageManagers,
  packageCommand
} from '../../../packages/duxt/app/utils/package-command';
import {
  codeKey,
  type CreateCode,
  type CreateColour
} from '../app/create/code';

/** The language and the text of each block, as `codeKey` names it. */
export type CodeBlocks = Map<string, { language: string; code: string }>;

/** Collects the fences of a parsed page and the commands it shows per manager. */
export function collectCode(nodes: unknown[], blocks: CodeBlocks): void {
  const add = (language: string, code: string) =>
    blocks.set(codeKey(language, code), { language, code: code.trimEnd() });
  for (const node of nodes) {
    if (!Array.isArray(node)) continue;
    const [tag, props, ...children] = node as [
      unknown,
      { code?: unknown; language?: unknown; command?: unknown } | undefined,
      ...unknown[]
    ];
    if (tag === 'pre' && typeof props?.code === 'string') {
      if (typeof props.language === 'string') add(props.language, props.code);
    } else if (
      tag === 'package-managers' &&
      typeof props?.command === 'string'
    ) {
      for (const manager of duxtPackageManagers) {
        const command = packageCommand(manager, props.command);
        if (command) add('bash', command);
      }
    }
    collectCode(children, blocks);
  }
}

const presets = Object.entries(themeCodes) as [
  ThemeCode,
  (typeof themeCodes)[ThemeCode]
][];

/** Highlights every block with every code preset at once. */
export async function prepareCode(blocks: CodeBlocks): Promise<CreateCode> {
  const known = [...blocks].flatMap(([key, { language, code }]) =>
    Object.hasOwn(bundledLanguages, language)
      ? [{ key, lang: language as BundledLanguage, code }]
      : []
  );
  if (!known.length) return { colours: [], blocks: {} };
  const names = presets.flatMap(([, { shiki }]) => [shiki.light, shiki.dark]);
  const highlighter = await createHighlighter({
    themes: names,
    langs: [...new Set(known.map(({ lang }) => lang))]
  });
  const colours = new Map<string, CreateColour>();
  const indexes = new Map<string, number>();
  try {
    return {
      blocks: Object.fromEntries(
        known
          .sort((one, other) => (one.key < other.key ? -1 : 1))
          .map(({ key: block, lang, code }) => {
            const { tokens } = highlighter.codeToTokens(code, {
              lang,
              themes: Object.fromEntries(names.map((name) => [name, name])),
              defaultColor: false
            });
            const runs: [length: number, colour: number][] = [];
            for (const [at, line] of tokens.entries()) {
              // The line break belongs to no token.
              if (at) runs.push([1, runs.at(-1)?.[1] ?? 0]);
              for (const { content, htmlStyle } of line) {
                const color = (name: string) => {
                  const value = htmlStyle?.[`--shiki-${name}`];
                  if (!value)
                    throw new Error(`${name} colours no "${content}"`);
                  return value;
                };
                const colour = Object.fromEntries(
                  presets.map(([preset, { shiki }]) => [
                    preset,
                    { light: color(shiki.light), dark: color(shiki.dark) }
                  ])
                ) as CreateColour;
                const key = JSON.stringify(colour);
                if (!indexes.has(key)) indexes.set(key, indexes.size);
                colours.set(key, colour);
                const index = indexes.get(key)!;
                const last = runs.at(-1);
                if (last?.[1] === index) last[0] += content.length;
                else runs.push([content.length, index]);
              }
            }
            return [block, runs];
          })
      ),
      colours: [...colours.values()]
    };
  } finally {
    highlighter.dispose();
  }
}
