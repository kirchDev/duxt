import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

const skills = ['duxt', 'upgrade-duxt'] as const;
type Skill = (typeof skills)[number];

const pages = [
  'docs/getting-started.md',
  'docs/de/getting-started.md'
] as const;
const unrelated = 'docs/reference.md';

const scenarios = [
  {
    name: 'page only',
    request:
      'Edit the Markdown pages for Getting Started and its German translation.',
    expected: ['duxt'],
    resolvedVersion: '0.25.0',
    requestedPages: pages
  },
  {
    name: 'version only',
    request: 'Upgrade the site to duxt 0.26.0.',
    expected: ['upgrade-duxt'],
    resolvedVersion: '0.26.0',
    requestedPages: []
  },
  {
    name: 'upgrade and page edit',
    request:
      'Edit the Markdown pages for Getting Started and its German translation, and upgrade the site to duxt 0.26.0.',
    expected: ['upgrade-duxt', 'duxt'],
    resolvedVersion: '0.26.0',
    requestedPages: pages
  }
] as const;

const documents = skills.map((skill) => {
  const text = readFileSync(
    new URL('../../../skills/' + skill + '/SKILL.md', import.meta.url),
    'utf8'
  );
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!frontmatter) throw new Error('Missing frontmatter for ' + skill);

  const { name, description } = parse(frontmatter[1]!) as {
    name: string;
    description: string;
  };
  if (name !== skill || !description) {
    throw new Error('Invalid skill metadata for ' + skill);
  }

  return { name: skill, description, body: text.slice(frontmatter[0].length) };
});

// The fixture recognizes only its explicit request vocabulary. Resolve a
// migration before applying authoring guidance for the installed version.
const intents = [
  /\b(?:upgrade|migrate|migration)\b/i,
  /\b(?:markdown pages?|translations?)\b/i
];

function route(request: string, available: typeof documents): Skill[] {
  return intents
    .filter((intent) => intent.test(request))
    .flatMap((intent) =>
      available
        .filter(({ description }) => intent.test(description))
        .map(({ name }) => name)
    );
}

it.each(scenarios)(
  'routes $name using the checked-in descriptions',
  ({ request, expected }) => {
    expect(route(request, documents)).toEqual(expected);
  }
);

it.each([
  'Also edit Markdown pages.',
  'Also edit documentation translations, including the German Getting Started translation.'
])('detects a competing page-only claim: %s', (claim) => {
  const competing = documents.map((document) =>
    document.name === 'upgrade-duxt'
      ? { ...document, description: `${document.description} ${claim}` }
      : document
  );

  expect(route(scenarios[0].request, competing)).toEqual([
    'duxt',
    'upgrade-duxt'
  ]);
});

it('detects an upgrade lost from a combined request', () => {
  const missingUpgrade = documents.filter(
    ({ name }) => name !== 'upgrade-duxt'
  );

  expect(route(scenarios[2].request, missingUpgrade)).toEqual(['duxt']);
});

it('requires the authoring skill to resolve the installed version and use matching guidance', () => {
  const authoring = documents[0]!.body;
  expect(authoring).toMatch(
    /## Resolve the target[\s\S]*?exact resolved [^.\n]+ version[\s\S]*?for a different target, check its matching public documentation[\s\S]*?## Apply and verify[\s\S]*?inspect the rendered routes/i
  );
});

it('requires the upgrade skill to confirm the resolved target in the consumer', () => {
  expect(documents[1]!.body).toMatch(
    /## Apply and verify[\s\S]*?resolved versions match the preview[\s\S]*?verify any route or behavior named in the guide/i
  );
});

// These are stored observations for a pnpm consumer with two translated pages.
// Its upgrade is a version bump. The owner requested no optional landing edits.
function dependencyFiles(version: string) {
  return {
    'package.json': JSON.stringify({
      dependencies: { '@kirchdev/duxt': version }
    }),
    'pnpm-lock.yaml': [
      "lockfileVersion: '9.0'",
      'importers:',
      '  .:',
      '    dependencies:',
      '      "@kirchdev/duxt":',
      '        specifier: ' + version,
      '        version: ' + version,
      ''
    ].join('\n')
  };
}

const before: Readonly<Record<string, string>> = {
  ...dependencyFiles('0.25.0'),
  [pages[0]]: '# Getting Started\n\nStart the site.',
  [pages[1]]: '# Erste Schritte\n\nStarte die Website.',
  [unrelated]: '# Reference\n\nProject settings.'
};

const pageEdits = {
  [pages[0]]: '# Getting Started\n\nRun the development server.',
  [pages[1]]: '# Erste Schritte\n\nStarte den Entwicklungsserver.'
};

type Step =
  | { skill: 'upgrade-duxt'; resolvedVersion: string }
  | { skill: 'duxt'; guidanceVersion: string }
  | { page: string; version: string };

type Outcome = {
  steps: readonly Step[];
  files: Readonly<Record<string, string>>;
};
type Scenario = (typeof scenarios)[number];

const upgrade = { skill: 'upgrade-duxt', resolvedVersion: '0.26.0' } as const;
const author = { skill: 'duxt', guidanceVersion: '0.26.0' } as const;
const rechecks = [
  { page: 'docs/getting-started.md', version: '0.26.0' },
  { page: 'docs/de/getting-started.md', version: '0.26.0' }
];
const combined: Outcome = {
  files: { ...before, ...dependencyFiles('0.26.0'), ...pageEdits },
  steps: [upgrade, author, ...rechecks]
};

const passing: Outcome[] = [
  {
    files: { ...before, ...pageEdits },
    steps: [
      { skill: 'duxt', guidanceVersion: '0.25.0' },
      { page: 'docs/getting-started.md', version: '0.25.0' },
      { page: 'docs/de/getting-started.md', version: '0.25.0' }
    ]
  },
  {
    files: { ...before, ...dependencyFiles('0.26.0') },
    steps: [upgrade]
  },
  combined
];

function checkOutcome(scenario: Scenario, { steps, files }: Outcome): string[] {
  const failures: string[] = [];
  const used = steps.filter((step) => 'skill' in step);
  if (used.map(({ skill }) => skill).join() !== scenario.expected.join()) {
    failures.push('skill order');
  }

  const allowedChanges = new Set<string>(scenario.requestedPages);
  const version = scenario.resolvedVersion;
  if (scenario.expected[0] === 'upgrade-duxt') {
    const migration = used.find((step) => step.skill === 'upgrade-duxt');
    if (migration?.resolvedVersion !== version) {
      failures.push('resolved upgrade version');
    }
    for (const [path, content] of Object.entries(dependencyFiles(version))) {
      allowedChanges.add(path);
      if (files[path] !== content)
        failures.push('target dependency missing: ' + path);
    }
  }

  for (const path of new Set([...Object.keys(before), ...Object.keys(files)])) {
    if (!allowedChanges.has(path) && files[path] !== before[path]) {
      failures.push('protected file changed: ' + path);
    }
  }

  if (scenario.requestedPages.length) {
    const authoring = used.find((step) => step.skill === 'duxt');
    if (authoring?.guidanceVersion !== version) {
      failures.push('authoring guidance version');
    }
    const afterAuthoring = authoring
      ? steps.slice(steps.indexOf(authoring) + 1)
      : [];
    for (const path of scenario.requestedPages) {
      if (!files[path] || files[path] === before[path]) {
        failures.push('requested edit missing: ' + path);
      }
      if (
        !afterAuthoring.some(
          (step) =>
            'page' in step && step.page === path && step.version === version
        )
      ) {
        failures.push('missing recheck: ' + path);
      }
    }
  }

  return failures;
}

it.each(
  scenarios.map((scenario, index) => ({ scenario, outcome: passing[index]! }))
)('accepts the stored $scenario.name outcome', ({ scenario, outcome }) => {
  expect(checkOutcome(scenario, outcome)).toEqual([]);
});

const failures = [
  {
    scenario: scenarios[1],
    outcome: {
      ...passing[1]!,
      files: {
        ...passing[1]!.files,
        'pnpm-lock.yaml': before['pnpm-lock.yaml']!
      }
    },
    failure: 'target dependency missing: pnpm-lock.yaml'
  },
  {
    scenario: scenarios[2],
    outcome: { ...combined, steps: [author, upgrade, ...rechecks] },
    failure: 'skill order'
  },
  {
    scenario: scenarios[2],
    outcome: {
      ...combined,
      steps: [upgrade, { ...author, guidanceVersion: '0.25.0' }, ...rechecks]
    },
    failure: 'authoring guidance version'
  },
  {
    scenario: scenarios[2],
    outcome: { ...combined, steps: [upgrade, author, rechecks[0]!] },
    failure: 'missing recheck: docs/de/getting-started.md'
  },
  {
    scenario: scenarios[2],
    outcome: {
      ...combined,
      steps: [upgrade, rechecks[1]!, author, rechecks[0]!]
    },
    failure: 'missing recheck: docs/de/getting-started.md'
  },
  {
    scenario: scenarios[0],
    outcome: {
      ...passing[0]!,
      files: {
        ...before,
        ...pageEdits,
        'pnpm-lock.yaml': dependencyFiles('0.26.0')['pnpm-lock.yaml']
      }
    },
    failure: 'protected file changed: pnpm-lock.yaml'
  },
  {
    scenario: scenarios[1],
    outcome: {
      ...passing[1]!,
      files: { ...passing[1]!.files, [unrelated]: '# Rewritten reference' }
    },
    failure: 'protected file changed: docs/reference.md'
  }
] satisfies { scenario: Scenario; outcome: Outcome; failure: string }[];

it.each(failures)(
  'rejects $scenario.name with $failure',
  ({ scenario, outcome, failure }) => {
    expect(checkOutcome(scenario, outcome)).toEqual([failure]);
  }
);
