import { parse } from 'yaml';
import type { SiteRepository } from './entries.ts';

type Options = { method?: string; body?: unknown };

export function github(token: string | undefined) {
  async function api<T>(
    path: string,
    options: Options = {}
  ): Promise<T | undefined> {
    const response = await fetch(new URL(path, 'https://api.github.com'), {
      method: options.method,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      headers: {
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15_000)
    });
    if (response.status === 404 || response.status === 204) return undefined;
    if (!response.ok) {
      throw new Error(
        `GitHub returned HTTP ${response.status} for ${path.split('?')[0]}.`
      );
    }
    return (await response.json()) as T;
  }

  async function contents(repo: string, path: string, ref?: string) {
    const segments = path.split('/').map(encodeURIComponent).join('/');
    const file = await api<{ encoding: string; content: string; type: string }>(
      `/repos/${repo}/contents/${segments}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`
    );
    if (!file) return undefined;
    if (file.type !== 'file' || file.encoding !== 'base64') {
      throw new Error(`Expected GitHub to return ${path} as a file.`);
    }
    return Buffer.from(file.content, 'base64');
  }

  async function permission(repo: string, login: string) {
    const result = await api<{ permission: string; role_name: string }>(
      `/repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`
    );
    return result?.role_name === 'maintain' ? 'maintain' : result?.permission;
  }

  /**
   * The workflow's token reads collaborators of its own repository only, so
   * `permission` answers nothing for a site's repository elsewhere. What any
   * token can read is who owns the repository and who shows their membership
   * of the organisation that does; either counts as operating the site.
   */
  async function publicOperator(repo: string, login: string) {
    return repositoryOperator(repo, login, async (org, member) => {
      const response = await fetch(
        new URL(
          `/orgs/${encodeURIComponent(org)}/public_members/${encodeURIComponent(member)}`,
          'https://api.github.com'
        ),
        {
          headers: {
            Accept: 'application/vnd.github+json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(15_000)
        }
      );
      if (response.status >= 500) {
        throw new Error(
          `GitHub returned HTTP ${response.status} for /orgs/${org}/public_members.`
        );
      }
      return response.status === 204;
    });
  }

  async function repositoryPackages(
    repository: SiteRepository,
    required: string[]
  ) {
    const { name, path } = repository;
    const repo = await api<{ private: boolean; default_branch: string }>(
      `/repos/${name}`
    );
    if (!repo || repo.private)
      throw new Error('Provide a public GitHub repository.');
    const ref = repo.default_branch;
    const prefix = path ? `${path}/` : '';
    const manifest = await contents(name, `${prefix}package.json`, ref);
    const names = new Set(
      dependencies(manifest && JSON.parse(manifest.toString('utf8')))
    );
    if (required.every((name) => names.has(name))) return [...names];

    const locks = await Promise.all([
      contents(name, 'pnpm-lock.yaml', ref),
      contents(name, 'package-lock.json', ref),
      ...(path
        ? [
            contents(name, `${prefix}pnpm-lock.yaml`, ref),
            contents(name, `${prefix}package-lock.json`, ref)
          ]
        : [])
    ]);
    const [pnpm, npm, nestedPnpm, nestedNpm] = locks;
    const selectedPnpm = nestedPnpm ?? pnpm;
    const selectedNpm = nestedNpm ?? npm;
    if (selectedPnpm) {
      const lock = parse(selectedPnpm.toString('utf8'), { maxAliasCount: 0 });
      const importer = nestedPnpm ? '.' : (path ?? '.');
      for (const dependency of dependencies(lock?.importers?.[importer]))
        names.add(dependency);
    }
    if (selectedNpm) {
      const importer = nestedNpm ? '' : (path ?? '');
      const lock = JSON.parse(selectedNpm.toString('utf8'));
      for (const dependency of dependencies(lock?.packages?.[importer]))
        names.add(dependency);
    }
    return [...names];
  }

  return { api, contents, permission, publicOperator, repositoryPackages };
}

/** The repository's owner, or a public member of the organisation that owns it. */
export async function repositoryOperator(
  repo: string,
  login: string,
  publicMember: (org: string, login: string) => Promise<boolean>
) {
  const owner = repo.split('/')[0] ?? '';
  if (!owner || !login) return false;
  if (owner.toLowerCase() === login.toLowerCase()) return true;
  return publicMember(owner, login);
}

function dependencies(manifest: unknown) {
  if (!manifest || typeof manifest !== 'object') return [];
  const value = manifest as Record<string, unknown>;
  return [
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies'
  ].flatMap((key) => {
    const dependencies = value[key];
    return dependencies &&
      typeof dependencies === 'object' &&
      !Array.isArray(dependencies)
      ? Object.keys(dependencies)
      : [];
  });
}
