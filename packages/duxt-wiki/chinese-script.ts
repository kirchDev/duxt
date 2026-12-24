const script = (locale: string | undefined) => {
  if (!locale || !/^zh(?:-|$)/i.test(locale)) return undefined;
  try {
    return new Intl.Locale(locale).maximize().script;
  } catch {
    return undefined;
  }
};

/**
 * Whether two locales are Chinese in different scripts.
 *
 * The rule is the core's (`app/utils/locale-script.ts`). It is repeated because
 * this layer also runs on a core that is older than that file.
 */
export function otherChineseScript(
  a: string | undefined,
  b: string | undefined
): boolean {
  const [first, second] = [script(a), script(b)];
  return Boolean(first && second && first !== second);
}
