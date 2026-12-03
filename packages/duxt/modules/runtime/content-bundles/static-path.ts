/**
 * A path as Nitro's static server looks it up: decoded, without the trailing
 * slash (the root stays `/`). Two spellings with one key are one file
 * (review of #203, round 10).
 */
export function staticPathKey(path: string): string {
  let decoded = path.split('?')[0]!;
  try {
    decoded = decodeURI(decoded);
  } catch {
    /* A malformed escape is looked up as written. */
  }
  return decoded.replace(/\/+$/, '') || '/';
}
