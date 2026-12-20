# Landing pages

<!-- BEGIN GENERATED DUXT REFERENCE -->

Source version `duxt@v0.26.0`. <!-- duxt-release -->

The matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.

## Home route and configuration

A consumer’s `app/pages/index.vue` can own the home route. The core route tries Markdown from an unprefixed, non-generated source in locale fallback order. It reads `layout: landing` on a root Markdown page in a combined deployment. An app with `duxt.deployment: "landing"` also accepts an ordinary Markdown root. A `docs` deployment serves the docs at its root. If no eligible page is found, the core home uses `duxt.landing`.

| Setting | Type | Input | Default |
| --- | --- | --- | --- |
| `badge` | `DuxtText \| DuxtBadge` | Optional | — |
| `headline` | `DuxtText` | Optional | — |
| `description` | `DuxtText` | Optional | — |
| `actions` | `DuxtAction[]` | Optional | `[{"label":"duxt.defaults.landing.actions.docs","docs":true,"icon":"lucide:arrow-right"}]` |
| `command` | `string \| DuxtLandingCommand` | Optional | — |
| `preview` | `DuxtPreview` | Optional | — |
| `wide` | `boolean` | Optional | — |
| `stats` | `DuxtStat[]` | Optional | — |
| `demo` | `DuxtLandingDemo` | Optional | — |
| `showcase` | `DuxtShowcase[]` | Optional | — |
| `features` | `DuxtFeature[]` | Optional | `[]` |
| `featuresTitle` | `DuxtText` | Optional | — |
| `highlights` | `DuxtFeature[]` | Optional | — |
| `highlightGroups` | `DuxtHighlightGroup[]` | Optional | — |
| `highlightsTitle` | `DuxtText` | Optional | — |
| `closing` | `{ title: DuxtText; action: DuxtAction; }` | Optional | — |

The configured headline falls back to `duxt.title`. A nonempty `demo.tabs` takes precedence over a single `preview`. For Markdown landings, `title` and `description` provide metadata and `seo.title` or `seo.description` override them.

Configured landing text can resolve i18n keys and locale records. The corresponding props in Markdown consume resolved values. For example, use the actual text for `landing-hero`’s `headline`.

```ts
type DuxtText = string | Record<string, string>;

interface DuxtLink {
    label: DuxtText;
    docs?: boolean;
    to?: string;
    icon?: string;
    description?: DuxtText;
    external?: boolean;
    children?: DuxtLink[];
    menu?: 'dropdown' | 'mega';
    columns?: number;
    width?: string;
    divided?: boolean;
    span?: number;
    hideLabel?: boolean;
    display?: 'row' | 'feature' | 'card' | 'callout' | 'more';
    image?: string;
    badge?: DuxtText;
    component?: string;
}

interface DuxtAction extends DuxtLink {
    variant?: 'default' | 'secondary' | 'outline' | 'ghost' | 'link' | 'destructive';
}

interface DuxtBadge {
    label: DuxtText;
    icon?: string;
    variant?: 'default' | 'secondary' | 'outline' | 'success' | 'destructive';
    to?: string;
    external?: boolean;
}

interface DuxtFeature {
    title: DuxtText;
    description?: DuxtText;
    icon?: string;
    to?: string;
    external?: boolean;
}

interface DuxtHighlightGroup {
    title: DuxtText;
    items: (DuxtFeature & {
        to: string;
    })[];
}

interface DuxtStat {
    value: string;
    label: DuxtText;
    icon?: string;
}

interface DuxtLandingCommand {
    sync?: string;
    choices: DuxtLandingCommandChoice[];
}

interface DuxtLandingCommandChoice {
    label: DuxtText;
    command: string;
    icon?: string;
    os?: DuxtOs[];
}

interface DuxtLandingDemo {
    tabs: DuxtDemoTab[];
    height?: string;
}

type DuxtDemoTab = DuxtDemoPageTab | DuxtDemoTerminalTab;

interface DuxtDemoPageTab {
    label: DuxtText;
    to: string;
    icon?: string;
    skeleton?: DuxtSkeletonVariant;
}

type DuxtDemoTerminalTab = DuxtTerminalSession & {
    label: DuxtText;
    icon?: string;
};

interface DuxtPreview {
    to?: string;
    height?: string;
    src?: string;
    srcDark?: string;
    live?: boolean;
    alt?: DuxtText;
}

interface DuxtShowcase extends DuxtShowcaseProse {
    reverse?: boolean;
    full?: boolean;
    tabGroup?: {
        title: DuxtText;
        description?: DuxtText;
    } | true;
    afterFeatures?: boolean;
    demo: DuxtDemo;
}

type DuxtOs = 'macos' | 'linux' | 'windows';

type DuxtSkeletonVariant = 'docs' | 'api' | 'text';

type DuxtTerminalSession = DuxtTerminalSteps | DuxtTerminalRecording;

interface DuxtShowcaseProse {
    badge?: DuxtText;
    icon?: string;
    title: DuxtText;
    description?: DuxtText;
    bullets?: DuxtShowcaseBullet[];
    action?: DuxtAction & {
        anchor?: DuxtText;
    };
}

type DuxtDemo = DuxtDemoFrame | DuxtDemoCode | DuxtDemoComponent | DuxtDemoImage | DuxtDemoOperation | DuxtDemoTerminal;

interface DuxtTerminalSteps extends DuxtTerminalOptions {
    terminal: DuxtTerminalStep[];
}

interface DuxtTerminalRecording extends DuxtTerminalOptions {
    cast: string;
    speed?: number;
    maxPause?: number;
}

interface DuxtShowcaseBullet {
    label: DuxtText;
    icon?: string;
}

interface DuxtDemoFrame {
    type: 'frame';
    to: string;
    height?: string;
    chrome?: boolean;
    skeleton?: DuxtSkeletonVariant;
}

interface DuxtDemoCode {
    type: 'code';
    files: DuxtDemoFile[];
}

interface DuxtDemoComponent {
    type: 'component';
    name: string;
    props?: Record<string, unknown>;
}

interface DuxtDemoImage {
    type: 'image';
    src: string;
    srcDark?: string;
    alt?: DuxtText;
}

interface DuxtDemoOperation {
    type: 'operation';
    to: string;
    layout?: 'panel' | 'split' | 'columns';
    samples?: DuxtShowcaseProse;
    height?: string;
}

type DuxtDemoTerminal = DuxtTerminalSession & {
    type: 'terminal';
    height?: string;
};

interface DuxtTerminalOptions {
    title?: DuxtText;
    loop?: boolean;
}

type DuxtTerminalStep = {
    delay?: number;
} & ({
    prompt: string;
} | {
    command: string;
} | {
    output: DuxtText;
} | {
    frames: DuxtText[];
} | {
    confirm: DuxtText;
    answer?: boolean | DuxtText;
} | {
    message: DuxtText;
    select: DuxtText[];
    pick: DuxtText;
} | {
    message: DuxtText;
    multiselect: DuxtText[];
    pick: DuxtText[];
});

interface DuxtDemoFile {
    name?: string;
    language?: string;
    code: string;
}
```

## Landing components in Markdown

| Component | Props (optional unless marked) | Slots |
| --- | --- | --- |
| `landing-actions` | `actions` (required) `readonly DuxtResolved<DuxtAction>[]`, `fallbackTo` `string` | — |
| `landing-closing` | `title` (required) `string`, `action` `DuxtResolved<DuxtAction>`, `fallbackTo` `string`, `command` `string \| DuxtResolved<DuxtLandingCommand>`, `headingId` `string` | `action`, `default` |
| `landing-command` | `command` (required) `string \| DuxtResolved<DuxtLandingCommand>` | — |
| `landing-demo` | `tabs` (required) `readonly DuxtResolved<DuxtDemoTab>[]`, `height` `string`, `poster` `DuxtResolved<DuxtPreview>`, `title` `string`, `headingId` `string`, `prefetch` `boolean` = `false` | — |
| `landing-feature-art` | `icon` `string`, `packageName` `string`, `sources` `{ label: string; icon: string; }[]`, `logo` `{ src: string; srcDark?: string; }`, `versions` `[ string, string, string ]`, `languages` `[ string, string, string, string ]` | — |
| `landing-feature-card` | `feature` (required) `DuxtResolved<DuxtFeature>`, `illustrated` `boolean` = `false` | `art` |
| `landing-features` | `features` (required) `readonly DuxtResolved<DuxtFeature>[]`, `illustrated` `boolean` = `false` | `art` |
| `landing-hero` | `headline` (required) `string`, `description` `string`, `badge` `string \| DuxtResolved<DuxtBadge>`, `actions` `readonly DuxtResolved<DuxtAction>[]`, `fallbackTo` `string`, `command` `string \| DuxtResolved<DuxtLandingCommand>`, `stats` `readonly DuxtResolved<DuxtStat>[]` | `actions`, `command`, `stats`, `default` |
| `landing-highlights` | `title` `string`, `items` `readonly DuxtResolved<DuxtFeature>[]`, `groups` `readonly DuxtResolved<DuxtHighlightGroup>[]`, `headingId` `string` | — |
| `landing-prose` | `prose` (required) `DuxtResolved<DuxtShowcaseProse>`, `headingId` `string`, `level` `2 \| 3` = `2` | — |
| `landing-section` | `title` `string`, `headingId` `string`, `hideHeading` `boolean` = `false` | `heading`, `default` |
| `landing-shell` | `wide` `boolean` = `false`, `padBottom` `boolean` = `false` | `default` |
| `landing-showcase` | `showcase` (required) `DuxtResolved<DuxtShowcase>`, `index` (required) `number`, `splitTabs` `number` | `demo`, `operation` |
| `landing-stats` | `stats` (required) `readonly DuxtResolved<DuxtStat>[]` | — |
| `landing-tabs` | `heading` (required) `{ title: string; description?: string; }`, `bands` (required) `{ showcase: DuxtResolved<DuxtShowcase>; index: number; }[]` | `operation` |
| `landing-versions` | `files` (required) `readonly { name?: string; language?: string; code: string; }[]` | — |

A site or companion layer can register its own landing components.

<!-- END GENERATED DUXT REFERENCE -->

A showcase demo with `type: 'operation'` requires the API Reference companion layer’s `DuxtOperationDemo` renderer or an `operation` slot supplied by the site.

## Edit the active home page

Resolve the host, app and locale for the requested home page. Keep the existing division of routes. If Vue owns the route, read the override and edit the template or the inputs it uses. If Markdown owns it, preserve its metadata and edit the component supplying the visible element. If the configured home supplies it, edit its app config.

Preview the actual home route and any affected locale. Inspect the requested visible element, metadata where relevant, and preserved navigation and calls to action. See the [worked landing edit](../examples/landing-edit.md).
