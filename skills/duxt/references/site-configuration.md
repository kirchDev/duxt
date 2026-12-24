# Site configuration

<!-- BEGIN GENERATED DUXT REFERENCE -->

Source version `duxt@v0.28.0`. <!-- duxt-release -->

The matching Duxt release tag identifies the published reference set. Copies from development commits are unpublished snapshots.

## Core app configuration

Set these options under `duxt` in the consuming site’s `app/app.config.ts`. The table shows the partial input and Duxt’s built-in defaults. Nuxt can concatenate arrays supplied by multiple layers before Duxt merges the result. Duxt replaces its default arrays with configured arrays and merges object keys.

| Setting | Type | Input | Default |
| --- | --- | --- | --- |
| `title` | `DuxtText` | Optional | `"duxt.defaults.title"` |
| `theme` | `DuxtTheme` | Optional | — |
| `deployment` | `'docs' \| 'landing'` | Optional | — |
| `health` | `string \| false` | Optional | — |
| `logo` | `{ src?: string; srcDark?: string; alt?: DuxtText; }` | Optional | — |
| `ogImage` | `{ accent?: string; theme?: 'dark' \| 'light'; }` | Optional | — |
| `locales` | `string[]` | Optional | — |
| `organization` | `{ name?: DuxtText; url?: string; logo?: string; }` | Optional | — |
| `pageIcon` | `string` | Optional | — |
| `version` | `string` | Optional | — |
| `copy` | `{ models?: { label: DuxtText; icon: string; url: string; }[]; }` | Optional | `{"models":[{"label":"duxt.page.copy.chatgpt","icon":"simple-icons:openai","url":"https://chatgpt.com/?q="},{"label":"duxt.page.copy.claude","icon":"simple-icons:claude","url":"https://claude.ai/new?q="},{"label":"duxt.page.copy.perplexity","icon":"simple-icons:perplexity","url":"https://www.perplexity.ai/search?q="}]}` |
| `contributors` | `{ avatarUrl?: string; }` | Optional | `{"avatarUrl":"https://github.com/{username}.png?size=40"}` |
| `progress` | `boolean` | Optional | `true` |
| `since` | `{ hideOlder?: boolean; }` | Optional | `{"hideOlder":true}` |
| `toc` | `{ enabled?: boolean; depth?: number; scrollOffset?: number; }` | Optional | `{"enabled":true,"depth":3,"scrollOffset":96}` |
| `search` | `{ fuzzy?: { threshold?: number; minMatchCharLength?: number; limit?: number; }; recentPages?: number; }` | Optional | `{"fuzzy":{"threshold":0.35,"minMatchCharLength":3,"limit":20},"recentPages":5}` |
| `shortcuts` | `{ singleCharacter?: boolean; }` | Optional | `{"singleCharacter":true}` |
| `announcements` | `DuxtAnnouncement[]` | Optional | `[]` |
| `announcementOptions` | `{ maxVisible?: DuxtAnnouncementMaxVisible; }` | Optional | — |
| `analytics` | `{ track?: (event: DuxtAnalyticsEvent) => unknown; }` | Optional | — |
| `navigation` | `DuxtLink[]` | Optional | `[{"label":"duxt.defaults.navigation.docs","icon":"lucide:book-open-text"}]` |
| `sections` | `DuxtSection[]` | Optional | `[]` |
| `sidebar` | `{ sections?: 'groups' \| 'picker'; collapsible?: boolean; poweredBy?: boolean; pageIcons?: boolean; }` | Optional | `{"sections":"groups","collapsible":true}` |
| `decisionLog` | `false \| DuxtDecisionLog` | Optional | `{"folder":"adr"}` |
| `aside` | `{ title?: DuxtText; links?: DuxtLink[]; }` | Optional | `{"title":"duxt.defaults.aside.title"}` |
| `links` | `DuxtLink[]` | Optional | `[]` |
| `landing` | `DuxtLanding` | Optional | `{"actions":[{"label":"duxt.defaults.landing.actions.docs","docs":true,"icon":"lucide:arrow-right"}],"features":[]}` |
| `packageManagers` | `DuxtPackageManager[]` | Optional | `["pnpm","npm","yarn","bun"]` |
| `breadcrumb` | `boolean` | Optional | `true` |
| `prevNext` | `boolean` | Optional | `true` |
| `feedback` | `boolean` | Optional | `true` |
| `pageInfo` | `boolean` | Optional | `true` |
| `copyPage` | `boolean` | Optional | `true` |
| `fullWidth` | `boolean` | Optional | `false` |
| `feed` | `{ path?: string; title?: DuxtText; }` | Optional | — |
| `sources` | `DuxtSourceInput[]` | Optional | — |
| `math` | `boolean` | Optional | — |
| `mermaid` | `MermaidOptions` | Optional | — |
| `sourceOptions` | `DuxtSourceOptionsInput` | Optional | — |
| `editions` | `DuxtEditionsInput` | Optional | — |
| `sectionTypes` | `Record<string, DuxtSectionTypeInput>` | Optional | — |
| `poweredBy` | `boolean` | Optional | — |
| `generator` | `false \| { packages?: boolean; }` | Optional | — |
| `versions` | `{ label: DuxtText; to?: string; description?: DuxtText; }[]` | Optional | — |
| `legal` | `{ imprint?: string; privacyPolicy?: string; terms?: string; }` | Optional | — |
| `footer` | `{ legal?: DuxtLink[]; copyright?: DuxtText; }` | Optional | — |

The build populates the following app configuration fields.

| Setting | Type | Input | Default |
| --- | --- | --- | --- |
| `resolvedSources` | `DuxtResolvedSource[]` | Optional | — |
| `resolvedPageTypes` | `Record<string, { layout: string; template: string; }>` | Optional | — |
| `layerVersion` | `string` | Optional | — |
| `layerHomepage` | `string` | Optional | — |
| `layerRepository` | `string` | Optional | — |

### Common input shapes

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

interface DuxtSection extends DuxtLink {
    pageIcon?: string;
}

type DuxtPackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

interface DuxtSourceInput {
    pageType?: string;
    path?: string;
    rootLinks?: readonly string[];
    content?: boolean;
    exclude?: {
        drafts?: string;
        partials?: string;
    };
    flavor?: string;
    repo?: string;
    refs?: DuxtRefInput[];
    locales?: DuxtSourceLocaleInput[];
    version?: string;
    default?: boolean;
    label?: DuxtText;
    name?: DuxtText;
    slug?: string;
    status?: DuxtSourceStatusInput;
    statusDefaults?: DuxtSourceStatusDefaultsInput;
    releases?: {
        select: 'all' | 'minor' | 'major' | 'line';
        prereleases?: boolean;
        min?: string;
        label?: string;
    };
    tagComponent?: string | readonly string[];
    origin?: {
        repo: string;
        ref?: string;
        path?: string;
    };
    history?: boolean;
    generated?: DuxtGeneratedSectionInput[];
}

interface DuxtSourceOptionsInput {
    showRepo?: boolean;
    showVersion?: boolean;
    defaultRef?: string;
    defaultLocale?: string;
}

type DuxtSourceLocaleInput = string | {
    locale: string;
    path?: string;
    repo?: string;
    ref?: DuxtRefInput;
};

type DuxtRefInput = string | {
    branch: string;
    label?: string;
    default?: boolean;
    status?: DuxtSourceStatusInput;
    locales?: DuxtSourceLocaleInput[];
} | {
    tag: string;
    label?: string;
    default?: boolean;
    status?: DuxtSourceStatusInput;
    locales?: DuxtSourceLocaleInput[];
};
```

Source, locale, edition and deployment options affect the build. Nuxt owns i18n’s default locale and base URL. A site or companion layer can add its own configuration.

<!-- END GENERATED DUXT REFERENCE -->

## Edit the effective configuration

Find the consuming project that owns the active deployment. Trace the setting to the consumer or layer that supplies it. Preserve existing translations, links and order. When a setting concerns the home route, use [Landing pages](landing.md).

For a menu edit, change the supplying app config in scope and inspect the rendered menu for duplicates. For a build-time setting, rebuild the target site. Check affected routes, menus, metadata or locales, and confirm translated labels resolve to readable text.
