/**
 * A changelog is TEXT a release tool wrote, not Markdown somebody authored.
 *
 * Its entries are commit subjects, and a subject may name a placeholder in
 * angle brackets: "read <name>-vX.Y.Z tags". Content reads `<name>` as an
 * element, and one that is no HTML element is a component — `Name` — which no
 * app has. The page then renders nothing where the word was, and a content
 * bundle refuses to pack ("unavailable MDC components").
 *
 * So a tag whose name is no HTML element is written as text: its `<` becomes
 * `&lt;`. HTML a hand-kept changelog uses on purpose — `<br>`, `<details>` —
 * stays HTML, and nothing inside code changes: a fence, or an inline code
 * span, already shows `<name>` as it is written.
 */

/** HTML's elements, by the living standard; SVG and MathML roots included. */
const HTML_ELEMENTS = new Set(
  (
    'a abbr address area article aside audio b base bdi bdo blockquote body br ' +
    'button canvas caption cite code col colgroup data datalist dd del details ' +
    'dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 ' +
    'h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label ' +
    'legend li link main map mark menu meta meter nav noscript object ol ' +
    'optgroup option output p picture pre progress q rp rt ruby s samp script ' +
    'search section select slot small source span strong style sub summary sup ' +
    'table tbody td template textarea tfoot th thead time title tr track u ul ' +
    'var video wbr math svg'
  ).split(' ')
);

/** `<name`, `</name`: a tag's start, its name captured. */
const TAG = /<(\/?)([A-Za-z][\w-]*)(?=[\s/>])/g;

/** A line that opens or closes a fence: three or more backticks or tildes. */
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function escapeLine(line: string): string {
  // Code spans keep what they hold: split on backtick runs and leave every
  // span between a run and its matching run alone.
  let out = '';
  let at = 0;
  while (at < line.length) {
    const open = line.indexOf('`', at);
    const text = open < 0 ? line.slice(at) : line.slice(at, open);
    out += text.replace(TAG, (match, slash: string, name: string) =>
      HTML_ELEMENTS.has(name.toLowerCase()) ? match : `&lt;${slash}${name}`
    );
    if (open < 0) break;
    const run = /^`+/.exec(line.slice(open))![0];
    const close = line.indexOf(run, open + run.length);
    // An unmatched run is a literal backtick, not the start of a span.
    const end = close < 0 ? open + run.length : close + run.length;
    out += line.slice(open, end);
    at = end;
  }
  return out;
}

/** The changelog with every tag that is no HTML element written as text. */
export function changelogText(text: string): string {
  let fence: string | undefined;
  return text
    .split(/(\r?\n)/)
    .map((part, index) => {
      if (index % 2) return part;
      const marker = FENCE.exec(part)?.[1];
      if (fence) {
        if (marker && marker[0] === fence[0] && marker.length >= fence.length)
          fence = undefined;
        return part;
      }
      if (marker) {
        fence = marker;
        return part;
      }
      return escapeLine(part);
    })
    .join('');
}
