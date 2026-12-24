import type { DuxtSearchSection } from '../composables/useFuzzySearch';

/**
 * Scripts in which a word is not what stands between two spaces.
 *
 * SQLite's full-text index splits text at spaces and punctuation and matches
 * the beginning of what is left. A Japanese, Chinese or Thai sentence is then
 * one long word that only its first characters find; Korean joins compounds,
 * Arabic and Hebrew write the article onto the noun; and the vowel signs of
 * Devanagari count as separators, so a term matches words that merely share
 * its consonants.
 */
const JOINED =
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}\p{scx=Deva}\p{scx=Arab}\p{scx=Hebr}]/u;
const LETTER = /\p{L}/u;

/** Whether the term has to be looked up as written rather than word by word. */
export function searchesLiterally(term: string): boolean {
  return [...term].some((char) => LETTER.test(char) && JOINED.test(char));
}

const normal = (text: string) => text.normalize('NFC').toLowerCase();

/**
 * The sections that contain every part of the term as written, a section
 * whose heading has it before one that only mentions it.
 */
export function literalHits(
  sections: DuxtSearchSection[],
  term: string,
  limit: number
): DuxtSearchSection[] {
  const parts = normal(term).split(/\s+/).filter(Boolean);
  if (!parts.length) return [];

  const ranked: DuxtSearchSection[][] = [[], [], []];
  for (const section of sections) {
    const title = normal(section.title);
    const content = normal(section.content);
    if (!parts.every((part) => title.includes(part) || content.includes(part)))
      continue;
    const inTitle = parts.every((part) => title.includes(part));
    ranked[!inTitle ? 2 : section.level > 1 ? 1 : 0]!.push(section);
  }
  return ranked.flat().slice(0, limit);
}
