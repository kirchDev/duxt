import { JSDOM } from 'jsdom';
import {
  folderForWebsite,
  type SiteEntry,
  type SiteRepository
} from './entries.ts';
import { getPublicPage, reachWebsite } from './public-web.ts';

export const packagePattern = /^@kirchdev\/duxt-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const operatorPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type Proof = {
  website: string;
  duxt: SiteEntry['verified']['duxt'];
  repository?: SiteRepository;
  declaredPackages?: string[];
};

export interface ProofSources {
  page: (website: string) => Promise<string>;
  wellKnown: (website: string) => Promise<string[]>;
  repositoryPackages: (
    repository: SiteRepository,
    required: string[]
  ) => Promise<string[]>;
  repositoryPermission: (
    repository: SiteRepository,
    login: string
  ) => Promise<boolean>;
}

export async function readWellKnown(website: string): Promise<string[]> {
  const url = new URL('/.well-known/duxt-showcase.json', website);
  const { status, body } = await getPublicPage(url.href, 32 * 1024);
  if (status !== 200) return [];
  const { operators } = JSON.parse(body.toString('utf8')) as {
    operators?: unknown;
  };
  if (!Array.isArray(operators)) return [];
  return operators
    .filter(
      (login): login is string =>
        typeof login === 'string' &&
        login.length <= 39 &&
        operatorPattern.test(login.toLowerCase())
    )
    .map((login) => login.toLowerCase());
}

function tags(html: string) {
  const { window } = new JSDOM(html);
  try {
    const lookup = (name: string) =>
      [...window.document.head.querySelectorAll<HTMLMetaElement>('meta[name]')]
        .filter((tag) => tag.name.toLowerCase() === name)
        .map((tag) => tag.content);
    return {
      generator: lookup('generator'),
      packages: lookup('duxt-packages'),
      operators: lookup('duxt-showcase')
    };
  } finally {
    window.close();
  }
}

export async function inspectSite(proof: Proof, sources: ProofSources) {
  folderForWebsite(proof.website);
  const html = await sources.page(proof.website);
  const metadata = tags(html);
  const declared = metadata.packages.length
    ? []
    : (proof.declaredPackages ?? []);
  const required = [...declared];
  if (proof.duxt === 'repository') {
    if (!proof.repository)
      throw new Error('Repository proof requires a public repository.');
    required.unshift('@kirchdev/duxt');
  } else if (!metadata.generator.includes('duxt')) {
    throw new Error(
      'The site did not publish the duxt generator tag in its initial HTML.'
    );
  }
  if (required.length) {
    if (!proof.repository)
      throw new Error(
        'Provide a public repository to verify declared packages.'
      );
    const installed = await sources.repositoryPackages(
      proof.repository,
      required
    );
    const missing = required.find((name) => !installed.includes(name));
    if (missing)
      throw new Error(
        `The repository does not show ${missing} at the specified path.`
      );
  }

  if (!metadata.packages.length) return { packages: declared, metadata };
  const packages = metadata.packages[0]?.split(',') ?? [];
  if (
    metadata.packages.length > 1 ||
    packages.some((name) => !packagePattern.test(name)) ||
    [...new Set(packages)].sort().join(',') !== packages.join(',')
  ) {
    throw new Error(
      'Use unique sorted duxt package names in the duxt-packages tag.'
    );
  }
  return { packages, metadata };
}

export async function verifySite(
  proof: Proof,
  login: string,
  sources: ProofSources
) {
  const { packages, metadata } = await inspectSite(proof, sources);
  let operator: SiteEntry['verified']['operator'];
  let operators: string[] | undefined;
  if (
    proof.repository &&
    (await sources.repositoryPermission(proof.repository, login))
  ) {
    operator = 'repository-permission';
  } else if (
    new URL(proof.website).pathname !== '/' &&
    metadata.operators.some((name) => name.toLowerCase() === login)
  ) {
    operator = 'meta-tag';
  } else {
    const wellKnown = await sources.wellKnown(proof.website);
    if (!wellKnown.includes(login)) {
      throw new Error('The issue author must prove they are a site operator.');
    }
    operator = 'well-known';
    operators = [...new Set(wellKnown)];
  }
  return { packages, operator, ...(operators ? { operators } : {}) };
}

export const webProofSources = { page: reachWebsite, wellKnown: readWellKnown };
