/** The links `duxt.legal` names, in the order the footer shows them. */
const NAMED = [
  ['imprint', 'duxt.footer.legal.imprint'],
  ['privacyPolicy', 'duxt.footer.legal.privacyPolicy'],
  ['terms', 'duxt.footer.legal.terms']
] as const;

/**
 * The footer's legal row: the named links that are set, labelled by duxt, then
 * whatever else the site lists in `footer.legal`.
 */
export function duxtLegalLinks(
  legal: DuxtConfig['legal'],
  others: readonly DuxtResolved<DuxtLink>[] | undefined,
  translate: (key: string) => string
): DuxtResolved<DuxtLink>[] {
  const named = NAMED.flatMap(([name, key]) => {
    const to = legal?.[name];
    return to
      ? [{ label: translate(key), to, external: /^(?:https?:)?\/\//i.test(to) }]
      : [];
  });

  return [...named, ...(others ?? [])];
}
