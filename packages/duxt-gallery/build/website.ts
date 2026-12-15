export function folderForWebsite(website: string): string {
  const match =
    /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z][a-z0-9-]*)(\/[^/?#\\\s]+(?:\/[^/?#\\\s]+)*)?$/.exec(
      website
    );
  const host = match?.[1];
  const url = URL.parse(website);
  if (
    !host ||
    !url ||
    (url.pathname === '/' ? url.origin : url.href) !== website ||
    website !== website.toLowerCase()
  ) {
    throw new Error(
      'Use a lowercase canonical HTTPS website without a port, query, fragment or trailing slash.'
    );
  }

  const path = match?.[2] ?? '';
  const segments = path.slice(1).split('/');
  if (
    host
      .split('.')
      .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    (path &&
      segments.some(
        (segment) =>
          !/^[a-z0-9._~!$&'()+,;=@%-]+$/.test(segment) ||
          /%(?![\da-f]{2})|%2[ef]|%5c|%00/.test(segment)
      ))
  ) {
    throw new Error(
      'The hostname or path cannot be used as a showcase folder.'
    );
  }
  return host + path;
}
