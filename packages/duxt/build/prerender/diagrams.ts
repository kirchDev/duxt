import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { MermaidDiagram } from '../mermaid/setup';
import { readRegularFile } from './files';
import { hashBytes } from './plan';

const fileName = 'diagrams.json';
const drawing = z.string().min(1);
const diagramsSchema = z.array(
  z.tuple([
    z.string().min(1),
    z.object({ light: drawing, dark: drawing }).optional()
  ])
);

/** Puts the inventory's diagrams next to the plan, which keeps their digest. */
export function captureDiagrams(snapshot: string, diagrams: MermaidDiagram[]) {
  const data = JSON.stringify(diagrams);
  writeFileSync(join(snapshot, fileName), data, { flag: 'wx' });
  return hashBytes(data);
}

/**
 * The diagrams a plan names, one for each of the site's sources.
 *
 * Anything else stops the build. It would change the pages of this process
 * alone, and drawing them again would hide that the plan is damaged.
 */
export function restoreDiagrams(
  snapshot: string,
  expected: string,
  sources: ReadonlySet<string>
): MermaidDiagram[] {
  const file = join(snapshot, fileName);
  const refuse = (reason: string): never => {
    throw new Error(
      `Cannot use the Mermaid diagrams in ${file}: ${reason}. Run the inventory again.`
    );
  };

  const data =
    readRegularFile(file) ??
    refuse('the plan names this file, but it is missing');
  if (hashBytes(data) !== expected)
    refuse('the file is not the one that the plan names');

  let diagrams: MermaidDiagram[];
  try {
    diagrams = diagramsSchema.parse(JSON.parse(data.toString()));
  } catch (error) {
    return refuse(
      error instanceof z.ZodError
        ? z.prettifyError(error)
        : (error as Error).message
    );
  }

  const missing = new Set(sources);
  const name = (source: string) => JSON.stringify(source.split('\n')[0]);
  for (const [source] of diagrams)
    if (!missing.delete(source))
      refuse(`${name(source)} is not on this site or listed twice`);
  for (const source of missing)
    refuse(`${name(source)} is on this site, but not listed`);
  return diagrams;
}
