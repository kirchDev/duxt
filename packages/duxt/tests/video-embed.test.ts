import { expect, it } from 'vitest';
import { duxtVideoEmbedUrl, duxtVideoPageUrl } from '../app/utils/video-embed';
import { videoLinks } from '../build/content/video-markdown';

it('embeds the variant of each provider that tracks least', () => {
  expect(duxtVideoEmbedUrl('youtube', { id: 'aqz-KE-bpKQ' })).toBe(
    'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ'
  );
  expect(duxtVideoEmbedUrl('youtube', { id: 'aqz-KE-bpKQ', start: '90' })).toBe(
    'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=90'
  );
  expect(
    duxtVideoEmbedUrl('vimeo', { id: 1084537, hash: 'abc', start: 5 })
  ).toBe('https://player.vimeo.com/video/1084537?dnt=1&h=abc#t=5s');
});

it('keeps an id inside its path and ignores a start that is no number', () => {
  expect(
    duxtVideoEmbedUrl('youtube', { id: '../x?autoplay=1', start: 'soon' })
  ).toBe('https://www.youtube-nocookie.com/embed/..%2Fx%3Fautoplay%3D1');
});

it('links the page a reader can open', () => {
  expect(duxtVideoPageUrl('youtube', { id: 'abc', start: 3 })).toBe(
    'https://www.youtube.com/watch?v=abc&t=3s'
  );
  expect(duxtVideoPageUrl('vimeo', { id: '1', hash: 'h' })).toBe(
    'https://vimeo.com/1/h'
  );
});

it('turns a video block into a link in the Markdown', () => {
  expect(
    videoLinks(
      'Before\n\n::youtube{id="abc" title="Five [quick] minutes"}\n::\n\nAfter'
    )
  ).toBe(
    'Before\n\n[Five \\[quick\\] minutes](https://www.youtube.com/watch?v=abc)\n\nAfter'
  );
  expect(videoLinks('::vimeo\n---\nid: 12\ntitle: "A talk"\n---\n::')).toBe(
    '[A talk](https://vimeo.com/12)'
  );
  // Nested in another block, which keeps its own closing line.
  expect(videoLinks('::steps\n:::youtube{id="abc"}\n:::\n::')).toBe(
    '::steps\n[YouTube](https://www.youtube.com/watch?v=abc)\n::'
  );
});

it('leaves an example in a code fence and an unfinished block alone', () => {
  for (const markdown of [
    '```mdc\n::youtube{id="abc"}\n::\n```',
    '````md\n```\n::youtube{id="abc"}\n::\n```\n````',
    '::youtube{id="abc"}\n\nText',
    '::youtube{title="No id"}\n::'
  ])
    expect(videoLinks(markdown)).toBe(markdown);
});
