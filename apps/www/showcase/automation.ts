import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { captureWebsite } from './capture.ts';
import { committedJson } from './committed-json.ts';
import {
  captureRequest,
  folderForWebsite,
  parseSiteEntry,
  previewName,
  readShowcase,
  type SiteEntry
} from './entries.ts';
import {
  captureLabel,
  issueFields,
  listedWebsite,
  recaptureRequested,
  packageDeclaration,
  removeLabel,
  submissionEntry,
  submissionLabel,
  updateLabel
} from './forms.ts';
import { github } from './github.ts';
import { convertCapture } from './preview.ts';
import { inspectSite, verifySite, webProofSources } from './proof.ts';

const directory = 'apps/www/showcase/sites';
const base = 'dev';
const bot = 'github-actions[bot]';

type Proposal = {
  website: string;
  entry?: SiteEntry;
  capture?: boolean;
  issue?: number;
  note: string;
  old?: SiteEntry;
};

type Plan = { proposals: Proposal[]; reply?: { issue: number; text: string } };
type Capture = { entry: SiteEntry; head: string; branch: string };
type Label = { name: string };
type Pull = {
  number: number;
  state: string;
  draft: boolean;
  merged: boolean;
  user: { login: string };
  head: { ref: string; sha: string; repo?: { full_name: string } };
  base: { ref: string; repo: { full_name: string } };
  labels: Label[];
};
type Event = {
  sender: { login: string };
  issue?: {
    number: number;
    body: string | null;
    user: { login: string };
    labels: Label[];
    state: string;
  };
  pull_request?: Pull;
  label?: Label;
};
type Health = Record<string, { failures: number; signature: string }>;

const repo = process.env.GITHUB_REPOSITORY!;
const eventFile = process.env.GITHUB_EVENT_PATH!;
const date = new Date();
const today = date.toISOString().slice(0, 10);
const forge = github(process.env.GH_TOKEN);
const proofSources = {
  ...webProofSources,
  // Read with the workflow's token: unauthenticated, the shared runners
  // exhaust GitHub's per-address limit and every read answers HTTP 403.
  repositoryPackages: forge.repositoryPackages,
  repositoryPermission: async (repository: { name: string }, login: string) =>
    ['write', 'maintain', 'admin'].includes(
      (await forge.permission(repository.name, login).catch(() => undefined)) ??
        ''
    ) || (await forge.publicOperator(repository.name, login))
};

function paths(website: string) {
  const folder = `${directory}/${folderForWebsite(website)}`;
  return { entry: `${folder}/site.json`, preview: `${folder}/${previewName}` };
}
function json(value: unknown) {
  return `${JSON.stringify(value, null, 2)}\n`;
}
function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}
function has(labels: Label[], label: string) {
  return labels.some(({ name }) => name === label);
}
function proofFor(entry: SiteEntry) {
  return {
    website: entry.website,
    repository: entry.repository,
    duxt: entry.verified.duxt,
    declaredPackages: entry.declaredPackages
  };
}
function signature(entry: SiteEntry) {
  const { website, repository, duxt } = proofFor(entry);
  return createHash('sha256')
    .update(JSON.stringify({ website, repository, duxt }))
    .digest('hex');
}
function entryHash(website: string) {
  return createHash('sha256').update(website).digest('hex').slice(0, 20);
}

async function proposeIssue(issue: NonNullable<Event['issue']>): Promise<Plan> {
  const add = has(issue.labels, submissionLabel);
  const update = has(issue.labels, updateLabel);
  const remove = has(issue.labels, removeLabel);
  if (
    issue.state !== 'open' ||
    [add, update, remove].filter(Boolean).length !== 1
  )
    return { proposals: [] };

  try {
    const fields = issueFields(issue.body ?? '');
    const login = issue.user.login.toLowerCase();
    const entries = readShowcase();
    if (add) {
      const entry = submissionEntry(fields, login, today);
      if (entries.some((site) => site.website === entry.website)) {
        throw new Error('This website is already listed. Use the update form.');
      }
      const proof = await verifySite(proofFor(entry), login, proofSources);
      entry.packages = proof.packages;
      entry.operators = proof.operators ?? entry.operators;
      entry.verified.operator = proof.operator;
      return {
        proposals: [
          {
            website: entry.website,
            entry: parseSiteEntry(entry),
            capture: true,
            issue: issue.number,
            note: 'Verified submission from a site operator.'
          }
        ]
      };
    }

    const website = listedWebsite(fields);
    const old = entries.find((site) => site.website === website);
    if (!old) throw new Error('This address is absent from the showcase.');
    const fromOperator =
      old.operators.includes(login) ||
      Boolean(
        old.repository &&
        (await proofSources.repositoryPermission(old.repository, login))
      );
    const note = fromOperator
      ? 'Request from a site operator.'
      : 'Request from outside the site’s operators.';
    if (remove) {
      return fromOperator
        ? { proposals: [{ website, old, issue: issue.number, note }] }
        : {
            proposals: [],
            reply: {
              issue: issue.number,
              text: 'Removal report for the showcase maintainer. Only an entry operator can request an automatic removal draft.'
            }
          };
    }

    const newWebsite = fields.get('New website') ?? old.website;
    const packageInput = fields.get('Companion packages');
    const moved = newWebsite !== old.website;
    if (moved && entries.some((site) => site.website === newWebsite)) {
      throw new Error('The new address is already listed.');
    }
    const category = fields.get('Category');
    const type = fields.get('Site type');
    const proof = fields.get('Duxt proof');
    const repoName = fields
      .get('Public GitHub repository')
      ?.replace(/^https:\/\/github\.com\//, '');
    const repoPath = fields.get('Repository path');
    const repoPathValue =
      repoPath === '.'
        ? undefined
        : (repoPath ??
          (repoName && repoName !== old.repository?.name
            ? undefined
            : old.repository?.path));
    const repository =
      repoName === 'none'
        ? undefined
        : repoName || old.repository?.name
          ? { name: repoName ?? old.repository!.name, path: repoPathValue }
          : undefined;
    if (repoPath && !repository)
      throw new Error('A repository path requires a repository.');
    const recapture = !moved && recaptureRequested(fields);
    if (recapture && !fromOperator)
      throw new Error('Only an entry operator can request a new preview.');
    const operatorInput = fields.get('Additional operators');
    if (operatorInput && !fromOperator)
      throw new Error('Only an entry operator can add operators.');
    if (
      moved &&
      fields.get('Capture and recheck consent') !==
        '- [x] I consent to a screenshot of this page and weekly checks.'
    ) {
      throw new Error(
        'Confirm screenshot and recheck consent for the new address.'
      );
    }
    const entry = parseSiteEntry({
      ...old,
      website: newWebsite,
      name: fields.get('Site name') ?? old.name,
      description: fields.get('Description') ?? old.description,
      category:
        category && category !== 'Keep current category'
          ? category
          : old.category,
      official:
        type && type !== 'Keep current site type'
          ? type === 'Official'
          : old.official,
      repository,
      declaredPackages: packageDeclaration(packageInput, old.declaredPackages),
      operators: operatorInput
        ? [
            ...new Set([
              ...old.operators,
              ...operatorInput
                .toLowerCase()
                .split(',')
                .map((item) => item.trim())
            ])
          ]
        : old.operators,
      verified: {
        ...old.verified,
        duxt:
          proof === 'Public repository'
            ? 'repository'
            : proof === 'Generator meta tag'
              ? 'meta-tag'
              : old.verified.duxt,
        operator:
          !repository && old.verified.operator === 'repository-permission'
            ? 'meta-tag'
            : old.verified.operator
      }
    });
    if (moved || signature(entry) !== signature(old)) {
      const result = await verifySite(proofFor(entry), login, proofSources);
      entry.packages = result.packages;
      entry.operators = [
        ...new Set([...entry.operators, ...(result.operators ?? [])])
      ];
      entry.verified = {
        duxt: entry.verified.duxt,
        operator: result.operator,
        at: today
      };
    } else if (packageInput !== undefined) {
      const { packages } = await inspectSite(proofFor(entry), proofSources);
      entry.packages = packages;
    }
    if (!moved && !recapture && json(entry) === json(old))
      throw new Error('The request does not change the entry.');
    return {
      proposals: [
        {
          website,
          entry,
          old,
          capture: moved || recapture,
          issue: issue.number,
          note
        }
      ]
    };
  } catch (error) {
    return {
      proposals: [],
      reply: {
        issue: issue.number,
        text:
          error instanceof Error
            ? error.message
            : 'The submission could not be verified.'
      }
    };
  }
}

async function proposeWeekly(previous: Health) {
  const health: Health = {};
  const proposals: Proposal[] = [];
  const cutoff = new Date(date);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  for (const entry of readShowcase()) {
    const website = entry.website;
    const current = signature(entry);
    let packages: string[];
    try {
      ({ packages } = await inspectSite(proofFor(entry), proofSources));
    } catch (error) {
      const old = previous[website];
      const failures = old?.signature === current ? old.failures + 1 : 1;
      health[website] = { failures, signature: current };
      console.warn('Showcase recheck failed', website, error);
      if (failures >= 2) {
        proposals.push({
          website,
          old: entry,
          note: `Two consecutive weekly checks failed. Site operators: ${entry.operators.map((login) => `@${login}`).join(', ')}.`
        });
      }
      continue;
    }
    health[website] = { failures: 0, signature: current };
    const commits = await forge.api<
      { commit: { committer: { date: string } } }[]
    >(
      `/repos/${repo}/commits?sha=${process.env.GITHUB_SHA}&path=${encodeURIComponent(paths(website).preview)}&per_page=1`
    );
    const lastCapture = commits?.[0]?.commit.committer.date ?? entry.added;
    const stale = new Date(lastCapture) < cutoff;
    if (stale || json(entry.packages) !== json(packages)) {
      proposals.push({
        website,
        entry: { ...entry, packages },
        old: entry,
        capture: stale,
        note: stale
          ? 'The preview is older than six months.'
          : 'The detected duxt packages changed.'
      });
    }
  }
  return { proposals, health };
}

type Addition = { path: string; contents: string };
type Deletion = { path: string };
function addition(path: string, value: string | Buffer): Addition {
  return { path, contents: Buffer.from(value).toString('base64') };
}

async function commit(
  branch: string,
  head: string,
  headline: string,
  additions: Addition[],
  deletions: Deletion[] = []
) {
  const response = await forge.api<{
    data?: {
      createCommitOnBranch?: {
        commit?: { oid: string; signature?: { isValid: boolean } };
      };
    };
    errors?: { message: string }[];
  }>('/graphql', {
    method: 'POST',
    body: {
      query:
        'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid signature { isValid } } } }',
      variables: {
        input: {
          branch: { repositoryNameWithOwner: repo, branchName: branch },
          expectedHeadOid: head,
          message: { headline },
          fileChanges: { additions, deletions }
        }
      }
    }
  });
  const result = response?.data?.createCommitOnBranch?.commit;
  if (!result?.signature?.isValid) {
    throw new Error(
      response?.errors?.[0]?.message ??
        'GitHub could not confirm a signed showcase commit.'
    );
  }
}

async function createDraft(proposal: Proposal) {
  const { website, capture, issue, note } = proposal;
  const old = proposal.old && parseSiteEntry(proposal.old);
  const entry = proposal.entry && parseSiteEntry(proposal.entry);
  if (
    (!entry && !old) ||
    (old && old.website !== website) ||
    (!old && entry?.website !== website) ||
    (issue !== undefined && (!Number.isSafeInteger(issue) || issue < 1)) ||
    (capture !== undefined && typeof capture !== 'boolean') ||
    typeof note !== 'string'
  )
    throw new Error('Invalid showcase proposal.');
  const prefix = `showcase/${entryHash(website)}-`;
  const branch = `${prefix}${issue ? `issue-${issue}` : `check-${process.env.GITHUB_RUN_ID}`}`;
  const pullRequests = await forge.api<Pull[]>(
    `/repos/${repo}/pulls?state=open&per_page=100`
  );
  if (
    pullRequests?.some(
      (pr) => pr.head.repo?.full_name === repo && pr.head.ref.startsWith(prefix)
    )
  ) {
    if (issue)
      await reply(
        issue,
        'There is already an open showcase draft for this website.'
      );
    return;
  }
  const ref = await forge.api<{ object: { sha: string } }>(
    `/repos/${repo}/git/ref/heads/${base}`
  );
  const head = ref?.object.sha;
  if (!head) throw new Error('The dev branch is unavailable.');
  const current = await forge.contents(repo, paths(website).entry, head);
  const existing = current ? JSON.parse(current.toString('utf8')) : null;
  if (
    old
      ? !existing || json(parseSiteEntry(existing)) !== json(old)
      : Boolean(existing)
  ) {
    if (issue)
      await reply(
        issue,
        'The listing changed on dev. Retry once those changes are published.'
      );
    return;
  }
  if (
    entry &&
    entry.website !== website &&
    (await forge.contents(repo, paths(entry.website).entry, head))
  ) {
    if (issue) await reply(issue, 'The new address is already listed on dev.');
    return;
  }
  const existingBranch = await forge.api<{ object: { sha: string } }>(
    `/repos/${repo}/git/ref/heads/${branch}`
  );
  if (!existingBranch) {
    await forge.api(`/repos/${repo}/git/refs`, {
      method: 'POST',
      body: { ref: `refs/heads/${branch}`, sha: head }
    });
  }
  const additions: Addition[] = [];
  const deletions: Deletion[] = [];
  if (old && (!entry || entry.website !== website)) {
    deletions.push(
      { path: paths(website).entry },
      { path: paths(website).preview }
    );
  }
  if (entry) {
    const entryPath = paths(entry.website).entry;
    additions.push(addition(entryPath, await committedJson(entryPath, entry)));
    if (capture)
      additions.push(
        addition(
          captureRequest,
          await committedJson(captureRequest, { website: entry.website })
        )
      );
  }

  const headline = entry
    ? old
      ? 'fix(showcase): update listing'
      : 'feat(showcase): add listing'
    : 'fix(showcase): remove listing';
  if (!existingBranch || existingBranch.object.sha === head) {
    await commit(branch, head, headline, additions, deletions);
  } else {
    throw new Error(
      'The draft branch was already committed. Inspect it before retrying.'
    );
  }
  const closing = issue
    ? `\n\nCloses #${issue}\n\n<!-- showcase-issue:${issue} -->`
    : '';
  const instructions = capture
    ? `\n\nA maintainer can apply \`${captureLabel}\` to capture the website. Wait for the preview commit before marking this draft ready.`
    : '';
  const pull = await forge.api<Pull>(`/repos/${repo}/pulls`, {
    method: 'POST',
    body: {
      title: `${headline} for ${new URL(website).hostname}`.slice(0, 100),
      body: `Website: \`${website}\`\n\n${note}` + instructions + closing,
      base,
      head: branch,
      draft: true
    }
  });
  if (!pull) throw new Error('GitHub did not return the draft pull request.');
  await forge.api(`/repos/${repo}/issues/${pull.number}/lock`, {
    method: 'PUT'
  });
  if (issue)
    await reply(
      issue,
      `Draft pull request #${pull.number} is open. Please continue the discussion here.`
    );
}

async function reply(issue: number, body: string) {
  if (!Number.isSafeInteger(issue) || issue < 1 || typeof body !== 'string')
    throw new Error('Invalid showcase issue reply.');
  await forge.api(`/repos/${repo}/issues/${issue}/comments`, {
    method: 'POST',
    body: { body }
  });
}

async function captureCandidate(
  number: number,
  head: string
): Promise<Capture | undefined> {
  const pull = await forge.api<Pull>(`/repos/${repo}/pulls/${number}`);
  if (
    !pull ||
    !pull.draft ||
    pull.state !== 'open' ||
    pull.user.login !== bot ||
    pull.head.repo?.full_name !== repo ||
    pull.base.repo.full_name !== repo ||
    !/^showcase\/[a-f0-9]{20}-(?:issue|check)-[0-9]+$/.test(pull.head.ref) ||
    pull.head.sha !== head ||
    !has(pull.labels, captureLabel)
  )
    return;
  const marker = await forge.contents(repo, captureRequest, head);
  if (!marker) return;
  const { website } = JSON.parse(marker.toString('utf8')) as {
    website: string;
  };
  const entryFile = await forge.contents(repo, paths(website).entry, head);
  if (!entryFile) throw new Error('The draft has no matching showcase entry.');
  const entry = parseSiteEntry(JSON.parse(entryFile.toString('utf8')));
  if (website !== entry.website)
    throw new Error('The capture does not match the entry.');
  return { entry, head, branch: pull.head.ref };
}

async function prepare(event: Event) {
  if (!event.pull_request || event.label?.name !== captureLabel) return;
  const permission = await forge.permission(repo, event.sender.login);
  if (permission !== 'admin' && permission !== 'maintain') return;
  const pull = event.pull_request;
  const capture = await captureCandidate(pull.number, pull.head.sha);
  return capture?.entry.website;
}

async function publishCapture(event: Event, capture: string) {
  const pull = event.pull_request!;
  const candidate = await captureCandidate(pull.number, pull.head.sha);
  if (!candidate)
    throw new Error('The approved draft or its head changed during capture.');
  const preview = convertCapture(capture);
  await commit(
    candidate.branch,
    candidate.head,
    'fix(showcase): publish approved preview',
    [addition(paths(candidate.entry.website).preview, preview)],
    [{ path: captureRequest }]
  );
  await forge.api(
    `/repos/${repo}/issues/${pull.number}/labels/${encodeURIComponent(captureLabel)}`,
    { method: 'DELETE' }
  );
}

async function setupLabels() {
  for (const [name, description] of [
    [submissionLabel, 'A request to add a site to the duxt showcase'],
    [updateLabel, 'A request to update a site in the duxt showcase'],
    [removeLabel, 'A request to remove a site from the duxt showcase'],
    [captureLabel, 'A maintainer has approved capturing the preview']
  ] as const) {
    if (
      !(await forge.api(`/repos/${repo}/labels/${encodeURIComponent(name)}`))
    ) {
      await forge.api(`/repos/${repo}/labels`, {
        method: 'POST',
        body: { name, description, color: '5942e9' }
      });
    }
  }
}

async function closeIssue(event: Event) {
  const pull = event.pull_request;
  if (
    !pull?.merged ||
    pull.user.login !== bot ||
    pull.head.repo?.full_name !== repo ||
    !/^showcase\/[a-f0-9]{20}-issue-\d+$/.test(pull.head.ref)
  )
    return;
  const number = Number(pull.head.ref.split('-').at(-1));
  const issue = await forge.api<NonNullable<Event['issue']>>(
    `/repos/${repo}/issues/${number}`
  );
  if (
    issue?.state === 'open' &&
    [submissionLabel, updateLabel, removeLabel].some((label) =>
      has(issue.labels, label)
    )
  ) {
    await forge.api(`/repos/${repo}/issues/${number}`, {
      method: 'PATCH',
      body: { state: 'closed', state_reason: 'completed' }
    });
  }
}

async function main(mode: string | undefined, input?: string) {
  function artifactFile(name: string) {
    if (!input || !isAbsolute(input)) {
      throw new Error('Provide an absolute showcase artifact directory.');
    }
    return join(input, name);
  }

  if (mode === 'capture') {
    if (!input) throw new Error('Provide a showcase capture website.');
    writeFileSync('capture.png', await captureWebsite(input));
    return;
  }
  const event = readJson<Event>(eventFile);
  if (mode === 'plan') {
    if (event.issue) {
      writeFileSync(
        'showcase-plan.json',
        json(await proposeIssue(event.issue))
      );
    } else {
      let previous: Health = {};
      try {
        previous = readJson<Health>('showcase-health.json');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      const { proposals, health } = await proposeWeekly(previous);
      writeFileSync('showcase-plan.json', json({ proposals }));
      writeFileSync('showcase-health.json', json(health));
    }
  } else if (mode === 'publish') {
    const { proposals, reply: response } = readJson<Plan>(
      artifactFile('showcase-plan.json')
    );
    await setupLabels();
    if (response) await reply(response.issue, response.text);
    for (const proposal of proposals) await createDraft(proposal);
  } else if (mode === 'prepare') {
    const website = await prepare(event);
    if (website) console.log(website);
  } else if (mode === 'publish-capture') {
    await publishCapture(event, artifactFile('capture.png'));
  } else if (mode === 'setup') {
    const permission = await forge.permission(repo, event.sender.login);
    if (permission === 'admin' || permission === 'maintain')
      await setupLabels();
  } else if (mode === 'close') {
    await closeIssue(event);
  } else {
    throw new Error('Unknown showcase workflow step.');
  }
}

if (import.meta.main) await main(process.argv[2], process.argv[3]);
