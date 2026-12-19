const unsafe: Record<string, string> = {
  '<': '\\u003C',
  '>': '\\u003E',
  '/': '\\u002F',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029'
};

// Writes a value as a JavaScript literal for a generated module. JSON alone
// leaves characters that end a script element or a line in older parsers.
export function toModuleLiteral(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>/\u2028\u2029]/g,
    (character) => unsafe[character]!
  );
}
