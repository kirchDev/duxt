import { describe, expect, it } from 'vitest';
import { standingErrorMessage } from '../app/utils/error-message';

const of = (statusCode: number, statusMessage?: string) =>
  standingErrorMessage({ statusCode, statusMessage });

describe('the message of an error page', () => {
  it('translates a 404 nobody wrote a message for', () => {
    expect(of(404, 'Page not found')).toBe('duxt.error.notFound');
    expect(of(404, 'Page Not Found: /de/gone')).toBe('duxt.error.notFound');
    expect(of(404, '')).toBe('duxt.error.notFound');
    expect(of(404)).toBe('duxt.error.notFound');
  });

  it('translates the phrase the server fills in for a failure', () => {
    expect(of(500, 'Server Error')).toBe('duxt.error.title');
    expect(of(500, 'Internal Server Error')).toBe('duxt.error.title');
    expect(of(503)).toBe('duxt.error.title');
  });

  it('keeps a message a site wrote', () => {
    expect(of(404, 'This guide was retired')).toBeUndefined();
    expect(of(404, 'Page not found: ask the platform team')).toBeUndefined();
    expect(of(403, 'Members only')).toBeUndefined();
    // The phrase belongs to a 404; another status with it is deliberate.
    expect(of(410, 'Page not found')).toBeUndefined();
  });
});
