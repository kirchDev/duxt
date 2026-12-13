const DAY = 86_400_000;
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' '
  );
const WEEKDAYS =
  'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const SHORT_MONTHS = MONTHS.map((month) => month.slice(0, 3));
const SHORT_WEEKDAYS = WEEKDAYS.map((day) => day.slice(0, 3));

const ALIASES = { D: '%m/%d/%y', F: '%Y-%m-%d', h: '%b' };
const WIDTHS = {
  C: 2,
  d: 2,
  e: 2,
  G: 4,
  g: 2,
  j: 3,
  m: 2,
  U: 2,
  u: 1,
  V: 2,
  W: 2,
  w: 1,
  Y: 4,
  y: 2
};
const NAMES = { A: WEEKDAYS, a: SHORT_WEEKDAYS, B: MONTHS, b: SHORT_MONTHS };

function utc(year: number, month = 1, day = 1) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function isoWeekStart(year: number) {
  const jan4 = utc(year, 1, 4);
  return jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * DAY;
}

function firstWeekStart(year: number, firstDay: number) {
  const jan1 = utc(year);
  return jan1.getTime() + ((firstDay - jan1.getUTCDay() + 7) % 7) * DAY;
}

function fullYear(short: number) {
  return short + (short >= 69 ? 1900 : 2000);
}

function fieldsOf(date: Date): Record<string, number> {
  const year = date.getUTCFullYear();
  const day = date.getUTCDay();
  const isoDay = day || 7;
  const isoYear = new Date(
    date.getTime() + (4 - isoDay) * DAY
  ).getUTCFullYear();
  const week = (start: number) =>
    1 + Math.floor((date.getTime() - start) / (7 * DAY));
  return {
    Y: year,
    y: year % 100,
    C: Math.floor(year / 100),
    m: date.getUTCMonth() + 1,
    B: date.getUTCMonth(),
    b: date.getUTCMonth(),
    d: date.getUTCDate(),
    e: date.getUTCDate(),
    j: 1 + (date.getTime() - utc(year).getTime()) / DAY,
    G: isoYear,
    g: isoYear % 100,
    V: week(isoWeekStart(isoYear)),
    U: week(firstWeekStart(year, 0)),
    W: week(firstWeekStart(year, 1)),
    u: isoDay,
    w: day,
    A: day,
    a: day
  };
}

function fromFields(
  fields: Record<string, number | undefined>
): Date | undefined {
  const { Y, y, C, m, b, B, d, e, j, G, g, V, U, W, u, w, a, A } = fields;
  const year =
    Y ??
    (y === undefined ? undefined : C === undefined ? fullYear(y) : 100 * C + y);
  const month =
    m ?? (b === undefined && B === undefined ? undefined : 1 + (b ?? B!));
  const day = d ?? e;
  if (year !== undefined && month !== undefined && day !== undefined)
    return utc(year, month, day);
  if (year !== undefined && j !== undefined) return utc(year, 1, j);

  const weekday = w ?? a ?? A ?? (u === undefined ? undefined : u % 7);
  if (weekday === undefined) return undefined;

  const isoYear = G ?? (g === undefined ? undefined : fullYear(g));
  if (isoYear !== undefined && V !== undefined) {
    return new Date(
      isoWeekStart(isoYear) + ((V - 1) * 7 + ((weekday + 6) % 7)) * DAY
    );
  }
  if (year !== undefined && (U !== undefined || W !== undefined)) {
    const firstDay = U !== undefined ? 0 : 1;
    const week = U ?? W!;
    return new Date(
      firstWeekStart(year, firstDay) +
        ((week - 1) * 7 + ((weekday + 7 - firstDay) % 7)) * DAY
    );
  }
}

export function isoReleaseDate(text: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(text)
    ? text
    : undefined;
}

/** Use the civil-date conversions that can round-trip in bumpthis's strftime format. */
export function compileReleaseDateFormat(
  format: unknown
): ((text: string) => string | undefined) | undefined {
  if (format === undefined) return undefined;
  const invalid = () =>
    new Error(
      'duxt: a changelog section needs a single-line strftime dateFormat that preserves year, month and day.'
    );
  if (
    typeof format !== 'string' ||
    /[()]/.test(format) ||
    [...format].some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || (code >= 127 && code <= 159);
    })
  )
    throw invalid();

  const parts = (
    format.match(/%%|%[-_0^#]?\d*[A-Za-z]|%|[^%]+/g) ?? []
  ).flatMap((part) =>
    Object.hasOwn(ALIASES, part.slice(1)) && part.startsWith('%')
      ? ALIASES[part.slice(1) as keyof typeof ALIASES].match(
          /%[a-zA-Z]|[^%]+/g
        )!
      : [part]
  );
  const tokens = parts.map((part) => {
    if (part === '%%' || !part.startsWith('%')) {
      const literal = part === '%%' ? '%' : part;
      return { pattern: RegExp.escape(literal), write: () => literal };
    }

    const [, modifier, specifiedWidth, field] =
      /^%([-_0^#]?)(\d*)([a-zA-Z])$/.exec(part) ?? [];
    if (!field) throw invalid();
    const names = NAMES[field as keyof typeof NAMES];
    if (names) {
      return {
        field,
        pattern: `(${names.join('|')})`,
        read: (text: string) =>
          names.findIndex((name) => name.toLowerCase() === text.toLowerCase()),
        write: (value: number) =>
          modifier === '^' ? names[value]!.toUpperCase() : names[value]!
      };
    }

    const defaultWidth = WIDTHS[field as keyof typeof WIDTHS];
    if (!defaultWidth || Number(specifiedWidth) >= 256) throw invalid();
    const width = Math.min(
      20,
      specifiedWidth ? Number(specifiedWidth) : defaultWidth
    );
    const pad =
      modifier === '_' || (field === 'e' && modifier !== '0') ? ' ' : '0';
    return {
      field,
      pattern: `([ ]{0,${width}}-?\\d{1,${Math.max(width, defaultWidth)}})`,
      read: Number,
      write: (value: number) =>
        modifier === '-' || (field === 'C' && !modifier && !specifiedWidth)
          ? String(value)
          : (value < 0 ? '-' : '') +
            String(Math.abs(value)).padStart(width, pad)
    };
  });
  const matcher = new RegExp(
    `^${tokens.map((token) => token.pattern).join('')}$`,
    'i'
  );
  const captures = tokens.filter((token) => token.field);
  const write = (date: Date) => {
    const values = fieldsOf(date);
    return tokens.map((token) => token.write(values[token.field!]!)).join('');
  };
  const parse = (text: string) => {
    const match = matcher.exec(text);
    if (!match) return undefined;
    const fields = Object.fromEntries(
      captures.map((token, index) => [
        token.field!,
        token.read!(match[index + 1]!)
      ])
    );
    const date = fromFields(fields);
    if (
      !date ||
      date.getUTCFullYear() < 1 ||
      date.getUTCFullYear() > 9999 ||
      write(date) !== text
    )
      return undefined;
    return date.toISOString().slice(0, 10);
  };

  for (const date of [utc(2026, 1, 5), utc(2028, 2, 29), utc(2029, 12, 31)]) {
    if (parse(write(date)) !== date.toISOString().slice(0, 10)) throw invalid();
  }
  return parse;
}
