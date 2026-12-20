import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { renderReferences, topics } from './render.ts';

const start = '<!-- BEGIN GENERATED DUXT REFERENCE -->';
const end = '<!-- END GENERATED DUXT REFERENCE -->';
const folder = (root: string) => join(root, 'skills/duxt/references');

function existing(directory: string) {
  try {
    return new Map(
      readdirSync(directory, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)))
        .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
        .map(({ name }) => [name, readFileSync(join(directory, name), 'utf8')])
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return new Map<string, string>();
    throw error;
  }
}

function generatedRegion(text: string) {
  const from = text.indexOf(start);
  const to = text.indexOf(end);
  if (
    from === -1 ||
    to === -1 ||
    to < from ||
    text.indexOf(start, from + start.length) !== -1 ||
    text.indexOf(end, to + end.length) !== -1
  )
    return undefined;
  return text.slice(from, to + end.length);
}

async function expected(root: string) {
  const { references, toc } = await renderReferences(root);
  const wanted = new Map(
    Object.entries(references).map(([name, body]) => [
      name,
      `${start}\n\n${body}\n\n${end}`
    ])
  );
  return { wanted, toc };
}

function obsolete(files: Map<string, string>, wanted: Map<string, string>) {
  return [...files].filter(
    ([name, text]) =>
      !wanted.has(name) && (text.includes(start) || text.includes(end))
  );
}

export async function checkReferences(root: string) {
  const { wanted, toc } = await expected(root);
  const files = existing(folder(root));
  const stale: string[] = [];
  for (const [name, region] of wanted) {
    const current = files.get(name);
    if (current === undefined) stale.push(`${name} is missing`);
    else if (generatedRegion(current) !== region)
      stale.push(`${name} differs from its sources`);
  }
  for (const [name] of obsolete(files, wanted))
    stale.push(`${name} is obsolete`);
  return { stale, toc };
}

export async function writeReferences(root: string) {
  const { wanted } = await expected(root);
  const target = folder(root);
  const files = existing(target);
  const next = new Map<string, string>();
  for (const [name, region] of wanted) {
    const current =
      files.get(name) ?? `# ${topics[name as keyof typeof topics]}\n`;
    const old = generatedRegion(current);
    if (!old && (current.includes(start) || current.includes(end))) {
      throw new Error(`${name}: malformed generated region`);
    }
    const position = old ? current.indexOf(old) : current.indexOf('\n');
    if (position === -1 || !current.startsWith('# '))
      throw new Error(`${name}: missing topic heading`);
    next.set(
      name,
      old
        ? current.slice(0, position) +
            region +
            current.slice(position + old.length)
        : current.slice(0, position) +
            '\n\n' +
            region +
            '\n' +
            current.slice(position)
    );
  }

  // Keep the installed folder complete if rendering, staging, or replacing it fails.
  const stage = mkdtempSync(join(dirname(target), '.references-'));
  const previous = join(stage, 'previous');
  const staged = join(stage, 'next');
  let moved = false;
  try {
    if (existsSync(target))
      cpSync(target, staged, { recursive: true, verbatimSymlinks: true });
    else mkdirSync(staged);
    for (const [name, text] of obsolete(files, wanted)) {
      const old = generatedRegion(text);
      if (!old) throw new Error(`${name}: malformed generated region`);
      const maintained = text.replace(old, '').trim();
      if (maintained && !/^# [^\n]+$/.test(maintained)) {
        writeFileSync(join(staged, name), maintained + '\n');
      } else {
        rmSync(join(staged, name));
      }
    }
    for (const [name, text] of next) {
      const file = join(staged, name);
      rmSync(file, { force: true });
      writeFileSync(file, text, { flag: 'wx' });
    }
    if (existsSync(target)) {
      renameSync(target, previous);
      moved = true;
    }
    try {
      renameSync(staged, target);
    } catch (error) {
      if (moved) renameSync(previous, target);
      throw error;
    }
    moved = false;
  } finally {
    if (!moved) rmSync(stage, { recursive: true, force: true });
  }
}
