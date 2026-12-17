/** One answer, as it is kept in the reader's browser. */
export interface DuxtConsentRecord {
  allowed: boolean;
  /** When, in milliseconds. */
  at: number;
  /** Given while the browser sent Global Privacy Control. */
  gpc?: boolean;
}

export type DuxtConsentRecords = Record<string, DuxtConsentRecord>;

const DAY = 86_400_000;

/**
 * The stored answers that still count. Anything unreadable or too old is no
 * answer, and neither is a yes from before the browser sent Global Privacy
 * Control.
 */
export function duxtConsentRecords(
  stored: unknown,
  {
    now,
    gpc,
    renewAfterDays = 365
  }: { now: number; gpc: boolean; renewAfterDays?: number }
): DuxtConsentRecords {
  if (!stored || typeof stored !== 'object') return {};

  return Object.fromEntries(
    Object.entries(stored).filter(([, entry]) => {
      const record = entry as Partial<DuxtConsentRecord> | null;
      if (typeof record?.allowed !== 'boolean') return false;
      if (typeof record.at !== 'number' || record.at > now) return false;
      if (now - record.at >= renewAfterDays * DAY) return false;
      return !(gpc && record.allowed && !record.gpc);
    })
  );
}

/** What the services are told. Global Privacy Control answers no for the rest. */
export function duxtConsentChoices(
  services: readonly DuxtConsentService[],
  records: DuxtConsentRecords,
  gpc: boolean
): Record<string, boolean | undefined> {
  return Object.fromEntries(
    services.map(({ id }) => [
      id,
      records[id]?.allowed ?? (gpc ? false : undefined)
    ])
  );
}

/**
 * What the banner asks about: every service without an answer, and nothing
 * while all of those ask in their own place.
 */
export function duxtConsentAsked(
  services: readonly DuxtConsentService[],
  records: DuxtConsentRecords
): DuxtConsentService[] {
  const asked = services.filter(({ id }) => !records[id]);
  return asked.some(({ inPlace }) => !inPlace) ? asked : [];
}

export function duxtConsentPurposes(
  services: readonly DuxtConsentService[]
): DuxtConsentService['purpose'][] {
  return [...new Set(services.map(({ purpose }) => purpose))];
}

/** Whether each switch starts on when the reader opens settings. */
export function duxtConsentSelection(
  services: readonly DuxtConsentService[],
  allowed: (id: string) => boolean | undefined
): Record<string, boolean> {
  return Object.fromEntries(
    services.map(({ id }) => [id, allowed(id) === true])
  );
}

/** The longest retention for each storage type declared by a service. */
export function duxtConsentStorage(cookies: readonly DuxtConsentCookie[]) {
  const rank = (lifetime: DuxtConsentCookie['lifetime']) =>
    lifetime === 'unlimited' ? Infinity : lifetime === 'session' ? 0 : lifetime;
  const longest = new Map<
    DuxtConsentCookie['type'],
    DuxtConsentCookie['lifetime']
  >();
  for (const { type, lifetime } of cookies) {
    const previous = longest.get(type);
    if (previous === undefined || rank(lifetime) > rank(previous))
      longest.set(type, lifetime);
  }
  return Array.from(longest, ([type, lifetime]) => ({ type, lifetime }));
}

/** A number of seconds in a reader-friendly unit: "1 year", "30 minutes". */
export function duxtConsentDuration(seconds: number, locale: string): string {
  const [unit, size] =
    seconds >= 365 * 86_400 && seconds % (365 * 86_400) === 0
      ? (['year', 365 * 86_400] as const)
      : seconds >= 86_400
        ? (['day', 86_400] as const)
        : seconds >= 3600
          ? (['hour', 3600] as const)
          : seconds >= 60
            ? (['minute', 60] as const)
            : (['second', 1] as const);

  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'long',
    maximumFractionDigits: 0
  }).format(Math.ceil(seconds / size));
}
