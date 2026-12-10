import { comparisonWords, type ComparisonWords } from './comparison-words';
import { replaceMdcBlocks } from './mdc-blocks';

const ANSWER = /:(yes|no|partly|unknown)(?![\w:-])/y;
const CODE = /(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/y;
const ATTRIBUTES = /\{[^{}]*\}/y;

function at(pattern: RegExp, text: string, index: number) {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

/** The index of the `]` closing the bracket at `start`, or -1. */
function closing(text: string, start: number): number {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const code = at(CODE, text, index);
    if (code) index += code[0].length - 1;
    else if (text[index] === '\\') index++;
    else if (text[index] === '[') depth++;
    else if (text[index] === ']' && --depth === 0) return index;
  }
  return -1;
}

/** One row with its answers as words, and an explanation in parentheses. */
function answers(row: string, words: ComparisonWords): string {
  let result = '';
  let index = 0;

  while (index < row.length) {
    const literal =
      at(CODE, row, index)?.[0] ??
      /^\\./.exec(row.slice(index, index + 2))?.[0];
    if (literal) {
      result += literal;
      index += literal.length;
      continue;
    }

    // Where MDC starts an inline component: not in the middle of a word.
    const answer = /^$|[\s|[(*_]/.test(row[index - 1] ?? '')
      ? at(ANSWER, row, index)
      : null;
    if (!answer) {
      result += row[index++];
      continue;
    }

    index += answer[0].length;
    const skipAttributes = () => {
      index += at(ATTRIBUTES, row, index)?.[0].length ?? 0;
    };
    result += words[answer[1] as keyof ComparisonWords];
    skipAttributes();
    const end = row[index] === '[' ? closing(row, index) : -1;
    if (end < 0) continue;

    const explanation = row.slice(index + 1, end).trim();
    if (explanation) result += ` (${explanation})`;
    index = end + 1;
    skipAttributes();
  }

  return result;
}

/**
 * `::comparison` as the plain table inside it, for a reader who gets the
 * Markdown. `locale` is asked only when there is a table to translate.
 */
export function comparisonTables(
  markdown: string,
  locale: () => string | undefined
): string {
  return replaceMdcBlocks(markdown, ['comparison'], ({ lines }) => {
    // Attributes may also be written as YAML above the table.
    const yaml =
      lines[0]?.trim() === '---'
        ? lines.findIndex((line, index) => index > 0 && line.trim() === '---')
        : -1;
    const words = comparisonWords(locale());
    return lines.slice(yaml + 1).map((line) => answers(line, words));
  });
}
