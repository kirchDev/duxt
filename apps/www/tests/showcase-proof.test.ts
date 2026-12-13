import { expect, it } from 'vitest';
import { verifySite } from '../showcase/proof.ts';

it('proves a path-based site from initial HTML without accepting an unrelated operator', async () => {
  const page = `<!doctype html><head>
    <meta name="generator" content="duxt">
    <meta content="@kirchdev/duxt-api-reference,@kirchdev/duxt-wiki" name="duxt-packages">
    <meta name="duxt-showcase" content="ExampleOperator">
  </head>`;
  const source = {
    website: 'https://docs.example.com/project',
    duxt: 'meta-tag' as const
  };
  const boundaries = {
    page: async () => page,
    wellKnown: async () => [],
    repositoryPackages: async () => [],
    repositoryPermission: async () => false
  };
  await expect(
    verifySite(source, 'exampleoperator', boundaries)
  ).resolves.toEqual({
    packages: ['@kirchdev/duxt-api-reference', '@kirchdev/duxt-wiki'],
    operator: 'meta-tag'
  });
  await expect(verifySite(source, 'other', boundaries)).rejects.toThrow(
    'site operator'
  );
});
