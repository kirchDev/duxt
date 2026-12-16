import { folderForWebsite, parseSiteEntry, type SiteEntry } from './entries.ts';

export type Proposal = {
  website: string;
  entry?: SiteEntry;
  capture?: boolean;
  issue?: number;
  note: string;
  old?: SiteEntry;
};

export type Plan = {
  proposals: Proposal[];
  reply?: { issue: number; text: string };
};

const decimal = /^[1-9][0-9]{0,14}$/;
const address = /^https:\/\/[a-z0-9._~!$&'()+,;=@%/-]+$/;
// Letters, marks, numbers, punctuation, symbols and plain white space, up to
// the length GitHub takes as one comment: no control or invisible format
// character, which a comment would carry unseen.
const text = /^[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}\t\n\r]{1,65536}$/u;
const unverified = 'The submission could not be verified.';

function issueNumber(value: unknown) {
  const digits = String(value);
  if (typeof value !== 'number' || !decimal.test(digits))
    throw new Error('Invalid showcase issue.');
  return Number(digits);
}

function plainText(value: unknown) {
  if (typeof value !== 'string' || !text.test(value))
    throw new Error('Invalid showcase text.');
  return value;
}

function listedWebsite(value: unknown) {
  if (typeof value !== 'string' || !address.test(value))
    throw new Error('Invalid showcase website.');
  folderForWebsite(value);
  return value;
}

function parseProposal(value: unknown): Proposal {
  if (!value || typeof value !== 'object')
    throw new Error('Invalid showcase proposal.');
  const fields = value as Record<string, unknown>;
  const website = listedWebsite(fields.website);
  const old = fields.old === undefined ? undefined : parseSiteEntry(fields.old);
  const entry =
    fields.entry === undefined ? undefined : parseSiteEntry(fields.entry);
  const { capture } = fields;
  if (
    (!entry && !old) ||
    (old && old.website !== website) ||
    (!old && entry?.website !== website) ||
    (capture !== undefined && typeof capture !== 'boolean')
  )
    throw new Error('Invalid showcase proposal.');
  const proposal: Proposal = { website, note: plainText(fields.note) };
  if (entry) proposal.entry = entry;
  if (old) proposal.old = old;
  if (capture !== undefined) proposal.capture = capture;
  if (fields.issue !== undefined) proposal.issue = issueNumber(fields.issue);
  return proposal;
}

/**
 * The plan as the publishing job may act on it. That job holds the token that
 * writes to the repository, and reads the plan from an artifact of a job that
 * handled an issue's text, so each field it forwards to GitHub is held to the
 * shape it has in a plan the automation wrote itself.
 */
export function parsePlan(value: unknown): Plan {
  const { proposals, reply } = (value ?? {}) as {
    proposals?: unknown;
    reply?: { issue?: unknown; text?: unknown };
  };
  if (!Array.isArray(proposals)) throw new Error('Invalid showcase plan.');
  const plan: Plan = {
    proposals: proposals.map((item) => parseProposal(item))
  };
  if (reply !== undefined) {
    plan.reply = {
      issue: issueNumber(reply?.issue),
      text: plainText(reply?.text)
    };
  }
  return plan;
}

/** An error's message where the publishing job would post it, else a general one. */
export function replyText(error: unknown) {
  return error instanceof Error && text.test(error.message)
    ? error.message
    : unverified;
}
