import { describe, expect, it } from 'vitest';
import { resolveDocumentationPath } from '../app/utils/documentation-link';

describe('resolveDocumentationPath', () => {
  it('keeps a root-source link at the website root', () => {
    expect(resolveDocumentationPath('/guide', '')).toBe('/guide');
  });

  it('keeps a normal link inside its prefixed source', () => {
    expect(resolveDocumentationPath('/guide', '/demo')).toBe('/demo/guide');
  });

  it('does not add a prefix a second time', () => {
    expect(resolveDocumentationPath('/demo/guide', '/demo')).toBe(
      '/demo/guide'
    );
  });

  it('resolves a tilde link from the website root', () => {
    expect(resolveDocumentationPath('~/reference/openapi', '/demo')).toBe(
      '/reference/openapi'
    );
  });

  it('resolves configured legacy links from the site root', () => {
    const rootLinks = ['/demo', '/demo/wiki'];
    expect(resolveDocumentationPath('/demo', '/0.15.x', rootLinks)).toBe(
      '/demo'
    );
    expect(resolveDocumentationPath('/demo/wiki', '/0.13.x', rootLinks)).toBe(
      '/demo/wiki'
    );
    expect(resolveDocumentationPath('/demo/other', '/0.13.x', rootLinks)).toBe(
      '/0.13.x/demo/other'
    );
  });
});
