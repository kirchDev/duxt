declare global {
  /**
   * The request the try-it client has built, as a sample generator receives it.
   *
   * Declared globally rather than exported from `app/utils/openapi.ts` because it is
   * public now: `duxt.requestSamples` takes a consumer's own generator, and this
   * is the whole of what such a generator is given. `body` is the editor's text,
   * not parsed — a generator that wants it as data parses it itself, and gets to
   * decide what to do when it is not JSON.
   */
  interface DuxtRequest {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string;
    /**
     * The component name of what a successful response returns, where the
     * document gave it one — `Widget`, or `Widget[]` for a list.
     *
     * This is what makes a TypeScript sample worth more than the JavaScript one
     * it would otherwise be character for character: `$fetch<Widget>(…)` is the
     * line somebody actually writes. Absent where the response schema is inline
     * rather than a `$ref`, which no generator can invent a name for — a sample
     * then simply has no type parameter.
     */
    responseType?: string;
  }

  /**
   * One code sample beside the try-it client.
   *
   * `generate` runs in the BROWSER, on every keystroke, because the sample has to
   * follow the request the reader is editing. It must therefore be synchronous,
   * pure, and cheap; it must not touch the network or the DOM.
   *
   * `language` is a Shiki id, and it is read at BUILD time: `modules/config.ts`
   * collects the ids of the configured samples and loads exactly those grammars
   * into the runtime highlighter, so a site pays for the languages it shows and
   * no others. A language Shiki does not know renders as plain text.
   *
   * `group` is the first level of the picker and `label` the second, so three
   * clients for one language cost one control rather than three tabs.
   */
  interface DuxtRequestSample {
    /** Stable across releases: it is also the value remembered in the cookie. */
    id: string;
    label: DuxtText;
    group: DuxtText;
    language: string;
    /**
     * The icon for this sample's GROUP, where the language does not answer for
     * it.
     *
     * Without one the picker draws `fileIcon(language)`, and the language is the
     * grammar rather than the tab: every JavaScript client asks for
     * `typescript`, so the tab reading "JavaScript" wore a TypeScript logo, and
     * `curl` wore a generic shell file. The first sample of a group that names
     * one wins, so a group needs it on at most one member — the shipped ones set
     * it on all of theirs, so dropping `fetch` from the list does not cost
     * JavaScript its mark.
     */
    icon?: string;
    generate: (request: DuxtRequest) => string;
  }

  /** Compatibility name for a request supplied to a code-sample generator. */
  type DuxtOpenApiRequest = DuxtRequest;

  interface DuxtConfig {
    /** Separate limits for derived examples and schema-tree rendering. */
    openapi?: { exampleDepth?: number; schemaDepth?: number };
    /**
     * The code samples the try-it client offers, in display order.
     *
     * A string picks one the layer ships — `curl`, `fetch`, `ofetch`,
     * `use-fetch`, `axios`, `python-requests`, `python-httpx`, `python-urllib`,
     * `go`, `php-guzzle`, `php-laravel`, `php-curl` — and an object adds one of
     * the site's own, or replaces a shipped one by reusing its id.
     *
     * Unset means the default seven. A configured list REPLACES rather than
     * extends, like every other list in `duxtDefaults`: otherwise a site
     * documenting a PHP API could add its clients but never drop the ones it
     * does not want.
     */
    requestSamples?: (string | DuxtRequestSample)[];
    /**
     * Extra Shiki grammars for the runtime highlighter, beyond the ones the
     * configured samples already name.
     *
     * The one case that needs it is `x-codeSamples`: a sample written into the
     * OpenAPI document is coloured in the browser like a generated one, and its
     * language is not visible to the build — the document may live in a
     * repository that has not been cloned yet. A spec carrying Ruby samples
     * names `ruby` here, and pays for that one grammar.
     */
    sampleLanguages?: string[];
  }
}
export {};
