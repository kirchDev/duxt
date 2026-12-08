export type DuxtVideoProvider = 'youtube' | 'vimeo';

export interface DuxtVideo {
  id: string | number;
  /** Seconds into the video. */
  start?: string | number;
  /** The second half of an unlisted Vimeo link: `vimeo.com/<id>/<hash>`. */
  hash?: string;
}

const seconds = (start: DuxtVideo['start']) =>
  Math.max(0, Math.floor(Number(start) || 0));

/**
 * Where the frame loads a video from: the provider's variant that tracks
 * least. The id is encoded, so it can never reach another path of that host.
 */
export function duxtVideoEmbedUrl(
  provider: DuxtVideoProvider,
  { id, start, hash }: DuxtVideo
): string {
  const path = encodeURIComponent(id);
  const from = seconds(start);

  if (provider === 'youtube')
    return `https://www.youtube-nocookie.com/embed/${path}${from ? `?start=${from}` : ''}`;

  const query = new URLSearchParams({ dnt: '1' });
  if (hash) query.set('h', hash);
  return `https://player.vimeo.com/video/${path}?${query}${from ? `#t=${from}s` : ''}`;
}

/** The video's own page, for a reader of the Markdown. */
export function duxtVideoPageUrl(
  provider: DuxtVideoProvider,
  { id, start, hash }: DuxtVideo
): string {
  const path = encodeURIComponent(id);
  const from = seconds(start);

  return provider === 'youtube'
    ? `https://www.youtube.com/watch?v=${path}${from ? `&t=${from}s` : ''}`
    : `https://vimeo.com/${path}${hash ? `/${encodeURIComponent(hash)}` : ''}${from ? `#t=${from}s` : ''}`;
}
