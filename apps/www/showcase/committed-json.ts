import { readFileSync } from 'node:fs';
import { format, type FormatConfig } from 'oxfmt';

// The repository's `format` check runs oxfmt over every file the automation
// commits, and `JSON.stringify` breaks short arrays across lines where oxfmt
// keeps them on one. Formatting with the repository's own settings keeps a
// generated listing green under that check.
const settings: FormatConfig = (() => {
  const { ignorePatterns: _ignored, ...options } = JSON.parse(
    readFileSync(new URL('../../../.oxfmtrc.json', import.meta.url), 'utf8')
  ) as FormatConfig & { ignorePatterns?: string[] };
  return options;
})();

export async function committedJson(path: string, value: unknown) {
  const { code, errors } = await format(
    path,
    `${JSON.stringify(value, null, 2)}\n`,
    settings
  );
  if (errors.length)
    throw new Error(`oxfmt could not format ${path}: ${errors[0]?.message}`);
  return code;
}
