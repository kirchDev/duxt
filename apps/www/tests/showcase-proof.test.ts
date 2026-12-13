import { expect, it } from 'vitest';
import { inspectSite, verifySite } from '../showcase/proof.ts';

it('uses the live package tag ahead of both the declaration and repository dependencies', async () => {
  const proof = {
    website: 'https://docs.example.com',
    repository: { name: 'example/project' },
    duxt: 'repository' as const,
    declaredPackages: ['@kirchdev/duxt-wiki']
  };
  const result = await inspectSite(proof, {
    page: async () =>
      '<meta name="duxt-packages" content="@kirchdev/duxt-api-reference">',
    wellKnown: async () => [],
    repositoryPackages: async () => ['@kirchdev/duxt', '@kirchdev/duxt-wiki'],
    repositoryPermission: async () => false
  });
  expect(result.packages).toEqual(['@kirchdev/duxt-api-reference']);
});

it('lists only declared packages that the repository shows when there is no live tag', async () => {
  const proof = {
    website: 'https://docs.example.com',
    repository: { name: 'example/project' },
    duxt: 'repository' as const
  };
  const sources = {
    page: async () => '<title>Project documentation</title>',
    wellKnown: async () => [],
    repositoryPackages: async () => [
      '@kirchdev/duxt',
      '@kirchdev/duxt-api-reference',
      '@kirchdev/duxt-wiki'
    ],
    repositoryPermission: async () => true
  };
  await expect(inspectSite(proof, sources)).resolves.toMatchObject({
    packages: []
  });
  await expect(
    verifySite(
      { ...proof, declaredPackages: ['@kirchdev/duxt-wiki'] },
      'example',
      sources
    )
  ).resolves.toMatchObject({ packages: ['@kirchdev/duxt-wiki'] });
  await expect(
    inspectSite(
      { ...proof, declaredPackages: ['@kirchdev/duxt-tfplugindocs'] },
      sources
    )
  ).rejects.toThrow('The repository does not show @kirchdev/duxt-tfplugindocs');
});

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
