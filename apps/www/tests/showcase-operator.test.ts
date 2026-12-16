import { expect, it, vi } from 'vitest';
import { github, repositoryOperator } from '../showcase/github.ts';

it('limits credentialed requests to the intended GitHub API endpoint', async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  try {
    const forge = github(undefined);
    await expect(forge.api('//example.test/repos/site')).rejects.toThrow(
      'relative GitHub API endpoint'
    );
    await expect(forge.api('/repos/../users/site')).rejects.toThrow(
      'relative GitHub API endpoint'
    );
    expect(fetch).not.toHaveBeenCalled();
    await expect(
      forge.api('/repos/kirchDev/duxt?per_page=1')
    ).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://api.github.com/repos/kirchDev/duxt?per_page=1'),
      expect.objectContaining({ redirect: 'error' })
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

const members = (pairs: string[]) => async (login: string) =>
  pairs
    .filter((pair) => pair.endsWith(`/${login}`))
    .map((pair) => pair.split('/')[0]!);

it('counts the owner of a personal repository as its operator', async () => {
  await expect(
    repositoryOperator('TitusKirch/skills', 'tituskirch', members([]))
  ).resolves.toBe(true);
});

it('counts a public member of the owning organisation', async () => {
  await expect(
    repositoryOperator(
      'kirchDev/forgemap',
      'TitusKirch',
      members(['kirchDev/TitusKirch'])
    )
  ).resolves.toBe(true);
});

it('refuses anyone else', async () => {
  await expect(
    repositoryOperator(
      'kirchDev/forgemap',
      'someone',
      members(['kirchDev/TitusKirch'])
    )
  ).resolves.toBe(false);
  await expect(
    repositoryOperator('', 'someone', members(['/someone']))
  ).resolves.toBe(false);
});
