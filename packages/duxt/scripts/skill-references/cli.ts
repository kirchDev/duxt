import { join } from 'node:path';
import { checkReferences, writeReferences } from './references.ts';
import { verifyRenderedToc } from './rendered-toc.ts';

const args = process.argv.slice(2);
const root = join(import.meta.dirname, '../../../..');

try {
  if (!args.length) {
    await writeReferences(root);
    console.log('Updated the Duxt skill references.');
  } else if (args.length === 1 && args[0] === '--check') {
    const { stale, toc } = await checkReferences(root);
    if (stale.length) {
      console.error('Duxt skill references are out of date.');
      for (const problem of stale) console.error(`  - ${problem}`);
      console.error('Run pnpm skill:references and commit the result.');
      process.exitCode = 1;
    } else {
      await verifyRenderedToc(toc);
      console.log(
        'Duxt skill references match their sources and the rendered TOC.'
      );
    }
  } else {
    throw new Error(
      'Use pnpm skill:references or pnpm check:skill-references.'
    );
  }
} catch (error) {
  console.error(
    `Duxt skill references: ${error instanceof Error ? error.message : String(error)}`
  );
  process.exitCode = 1;
}
