import { expect, it } from 'vitest';
import { committedJson } from '../showcase/committed-json.ts';

it('writes a listing the format check accepts', async () => {
  const listing = await committedJson(
    'apps/www/showcase/sites/example.com/site.json',
    { name: 'Example', operators: ['tituskirch'], packages: [] }
  );

  expect(listing).toBe(
    '{\n  "name": "Example",\n  "operators": ["tituskirch"],\n  "packages": []\n}\n'
  );
});
