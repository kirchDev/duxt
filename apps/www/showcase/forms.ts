import { folderForWebsite, parseSiteEntry, type SiteEntry } from './entries.ts';

export const submissionLabel = 'showcase: add';
export const updateLabel = 'showcase: update';
export const removeLabel = 'showcase: remove';
export const captureLabel = 'showcase: capture approved';

export function packageDeclaration(
  input: string | undefined,
  previous?: string[]
) {
  if (input === undefined) return previous;
  if (input === 'none') return undefined;
  return input
    .split(',')
    .map((name) => name.trim())
    .sort();
}

export function issueFields(body: string) {
  const values = new Map<string, string>();
  const headings = new Set<string>();
  const entries = body.replaceAll('\r\n', '\n').split(/^### (.+)$/m);
  for (let i = 1; i < entries.length; i += 2) {
    const name = entries[i]!;
    if (headings.has(name)) throw new Error(`The ${name} field appears twice.`);
    headings.add(name);
    const value = entries[i + 1]!.trim();
    if (value && value !== '_No response_') values.set(name, value);
  }
  return values;
}

export function submissionEntry(
  fields: Map<string, string>,
  login: string,
  today: string
): SiteEntry {
  const existingRepo = fields.get('Public GitHub repository');
  const path = fields.get('Repository path');
  if (path && !existingRepo)
    throw new Error('A repository path requires a repository.');
  const repo = existingRepo?.replace(/^https:\/\/github\.com\//, '');
  const proof = fields.get('Duxt proof');
  if (proof !== 'Public repository' && proof !== 'Generator meta tag') {
    throw new Error('Choose a duxt proof.');
  }
  if (
    fields.get('Capture and recheck consent') !==
    '- [x] I consent to a screenshot of this page and weekly checks.'
  ) {
    throw new Error('Confirm screenshot and recheck consent.');
  }
  const official = fields.get('Site type');
  if (official !== 'Official' && official !== 'Community')
    throw new Error('Choose a site type.');
  return parseSiteEntry({
    name: fields.get('Site name'),
    website: fields.get('Website'),
    description: fields.get('Description'),
    category: fields.get('Category'),
    official: official === 'Official',
    ...(repo ? { repository: { name: repo, ...(path ? { path } : {}) } } : {}),
    packages: [],
    declaredPackages: packageDeclaration(fields.get('Companion packages')),
    operators: [login],
    verified: {
      duxt: proof === 'Public repository' ? 'repository' : 'meta-tag',
      operator: 'meta-tag',
      at: today
    },
    added: today
  });
}

export const recaptureOption = 'Capture a new screenshot of the site.';

/** Whether an update request asks for a fresh preview of an unmoved site. */
export function recaptureRequested(fields: Map<string, string>) {
  return fields.get('New preview') === `- [x] ${recaptureOption}`;
}

export function listedWebsite(fields: Map<string, string>) {
  const website = fields.get('Current website') ?? '';
  folderForWebsite(website);
  return website;
}
