import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { stagePageCache } from '../../../packages/duxt/build/prerender/page-cache.ts';

const [, , output, destination] = process.argv;
if (!output || !destination)
  throw new Error('Provide the validated site and cache directory.');

stagePageCache(output, destination);
const witness = '.duxt-og-witness.jsonl';
if (existsSync(join(output, witness)))
  copyFileSync(join(output, witness), join(destination, witness));
