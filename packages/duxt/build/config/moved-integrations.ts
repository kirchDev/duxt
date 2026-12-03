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
 * A landing `operation` demo renders the API reference's try-it client, so a
 * site that configures one without that package has a band with nothing in it.
 * Throws naming the package; `sectionTypes` is the registry the layers built.
 */
export function assertLandingIntegrations(config?: {
  sectionTypes?: Record<string, unknown>;
  landing?: { showcase?: ({ demo?: { type?: string } } | undefined)[] };
}): void {
  const operation = config?.landing?.showcase?.some(
    (band) => band?.demo?.type === 'operation'
  );
  if (operation && !config?.sectionTypes?.openapi)
    throw new Error(
      'duxt: `landing.showcase` has an `operation` demo, which the try-it ' +
        `client of ${API_REFERENCE} renders. Install it and add it to ` +
        "`extends` after '@kirchdev/duxt'."
    );
}
