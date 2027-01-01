import { describe, expect, it } from 'vitest';
import { oncePerRequest } from '../app/utils/once-per-request';

function counted<T>(value: T) {
  const read = Object.assign(
    () => {
      read.calls++;
      return Promise.resolve(value);
    },
    { calls: 0 }
  );

  return read;
}

describe('oncePerRequest', () => {
  it('reads once for a request, however many ask', async () => {
    const request = {};
    const read = counted(['tree']);

    const answers = await Promise.all(
      Array.from({ length: 7 }, () => oncePerRequest(request, 'docs', read))
    );

    expect(read.calls).toBe(1);
    expect(answers.every((answer) => answer === answers[0])).toBe(true);
  });

  it('answers a later caller from the read that already finished', async () => {
    const request = {};
    const read = counted('tree');

    await oncePerRequest(request, 'docs', read);
    await oncePerRequest(request, 'docs', read);

    expect(read.calls).toBe(1);
  });

  it('keeps nothing for the next request', async () => {
    const read = counted('tree');

    await oncePerRequest({}, 'docs', read);
    await oncePerRequest({}, 'docs', read);

    expect(read.calls).toBe(2);
  });

  it('reads each key of a request on its own', async () => {
    const request = {};
    const docs = counted('docs');
    const guides = counted('guides');

    expect(await oncePerRequest(request, 'docs', docs)).toBe('docs');
    expect(await oncePerRequest(request, 'guides', guides)).toBe('guides');
    expect([docs.calls, guides.calls]).toEqual([1, 1]);
  });

  it('keeps an answer that is undefined', () => {
    const request = {};
    let calls = 0;
    const find = () => void calls++;

    oncePerRequest(request, 'docs', find);
    oncePerRequest(request, 'docs', find);

    expect(calls).toBe(1);
  });

  it('asks again after a caller that threw', () => {
    const request = {};
    const fail = () => {
      throw new Error('no config');
    };

    expect(() => oncePerRequest(request, 'docs', fail)).toThrow('no config');
    expect(oncePerRequest(request, 'docs', () => 'tree')).toBe('tree');
  });

  it('hands every caller the failure of the one read', async () => {
    const request = {};
    let calls = 0;
    const read = () => {
      calls++;
      return Promise.reject(new Error('no database'));
    };

    await expect(oncePerRequest(request, 'docs', read)).rejects.toThrow(
      'no database'
    );
    await expect(oncePerRequest(request, 'docs', read)).rejects.toThrow(
      'no database'
    );
    expect(calls).toBe(1);
  });
});
