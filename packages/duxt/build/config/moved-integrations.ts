/**
 * Integrations that left the core for packages of their own (#129, ADR-0016),
 * by the name a site's config uses for them.
 *
 * The one file in the core that names them, and only so the error a site
 * meets after upgrading says which package to add, instead of just "unknown".
 * Nothing here dispatches on them: the core still knows only the section
 * types, flavors and components the layers it extends register.
 */
const API_REFERENCE = '@kirchdev/duxt-api-reference';
const TFPLUGINDOCS = '@kirchdev/duxt-tfplugindocs';

const moved = {
  sectionType: { openapi: API_REFERENCE, bruno: API_REFERENCE },
  sourceFlavor: { tfplugindocs: TFPLUGINDOCS }
} as const satisfies Record<string, Record<string, string>>;

/** The package to add for a section type or flavor that moved out, if any. */
export function movedIntegrationPackage(
  kind: keyof typeof moved,
  name: string
): string | undefined {
  return (moved[kind] as Record<string, string>)[name];
}

/** The sentence an "unknown" error ends with, or nothing. */
export function movedIntegrationHint(
  kind: keyof typeof moved,
  name: string
): string {
  const pkg = movedIntegrationPackage(kind, name);
  return pkg
    ? ` "${name}" moved out of @kirchdev/duxt into ${pkg}: install it and ` +
        `add it to \`extends\` after '@kirchdev/duxt'.`
    : '';
}

/**
 * `duxt` keys only the API reference reads. Its own app.config sets them, so a
 * site that has one without that layer wrote it itself, for a client that is
 * no longer there.
 */
const API_REFERENCE_KEYS = ['openapi', 'requestSamples', 'sampleLanguages'];

/**
 * Configuration that only works with the API reference, on a site that does
 * not extend it: a landing `operation` demo (the try-it client renders it) or
 * one of {@link API_REFERENCE_KEYS}. Throws naming the package. Whether the
 * layer is there is read off `sectionTypes`, the registry the layers built.
 */
export function assertMovedIntegrationConfig(
  config?: {
    sectionTypes?: Record<string, unknown>;
    landing?: { showcase?: ({ demo?: { type?: string } } | undefined)[] };
  } & Record<string, unknown>
): void {
  if (config?.sectionTypes?.openapi) return;
  const install =
    `Install ${API_REFERENCE} and add it to \`extends\` after ` +
    "'@kirchdev/duxt'.";
  if (
    config?.landing?.showcase?.some((band) => band?.demo?.type === 'operation')
  )
    throw new Error(
      'duxt: `landing.showcase` has an `operation` demo, which the try-it ' +
        `client of ${API_REFERENCE} renders. ${install}`
    );
  const keys = API_REFERENCE_KEYS.filter((key) => config?.[key] !== undefined);
  if (keys.length)
    throw new Error(
      `duxt: ${keys.map((key) => `\`duxt.${key}\``).join(', ')} ` +
        `configure${keys.length === 1 ? 's' : ''} ${API_REFERENCE}, which ` +
        `this site does not extend. ${install}`
    );
}
