import { expect, it } from 'vitest';
import { repositoryOperator } from '../showcase/github.ts';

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
