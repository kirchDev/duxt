import { expect, it } from 'vitest';
import { comparablePayload } from '../scripts/consumer-prerender.ts';

it('ignores the order in which requests were stored and undefined keys', () => {
  // The first page fetched `nav` itself; the second read it from the cache.
  const fetched =
    '[{"data":1,"_errors":6},["ShallowReactive",2],{"nav":3,"page":5},[4],{"title":5,"page":-1},"Guide",["ShallowReactive",7],{"nav":-1,"page":-1}]';
  const cached =
    '[{"data":1,"_errors":5},["ShallowReactive",2],{"page":3,"nav":4},"Guide",[6],["ShallowReactive",7],{"title":3},{"page":-1,"nav":-1}]';
  expect(comparablePayload(cached)).toBe(comparablePayload(fetched));
  expect(
    comparablePayload('[{"_errors":1},{"page":2,"nav":3},"Gone","Late"]')
  ).toBe(comparablePayload('[{"_errors":1},{"nav":2,"page":3},"Late","Gone"]'));
});

const payload =
  '[{"data":1,"state":6},["ShallowReactive",2],{"nav":3},[4,5],"Guide","API",["Reactive",7],{"open":8,"since":9},true,"0.1.0"]';

it('keeps a payload that has neither difference', () => {
  const text = payload.replace('API', 'docs\\u002F\\u003Ctag>');
  expect(comparablePayload(text)).toBe(text);
});

it.each([
  ['a changed value', payload.replace('"API"', '"CLI"')],
  ['a changed array order', payload.replace('[4,5]', '[5,4]')],
  [
    'a missing key with a value',
    '[{"data":1,"state":6},["ShallowReactive",2],{"nav":3},[4,5],"Guide","API",["Reactive",7],{"open":8},true]'
  ],
  [
    'another key order outside `data` and `_errors`',
    payload.replace('{"open":8,"since":9}', '{"since":9,"open":8}')
  ],
  [
    'an array item that became undefined',
    '[{"data":1,"state":5},["ShallowReactive",2],{"nav":3},[4,-1],"Guide",["Reactive",6],{"open":7,"since":8},true,"0.1.0"]'
  ]
])('reports %s', (_, changed) => {
  expect(comparablePayload(changed)).not.toBe(payload);
});

it.each([
  ['cut off', payload.slice(0, -1)],
  ['without entries', '[]'],
  ['of an unknown type', payload.replace('Reactive",7', 'Unknown",7')],
  ['with a reference past its end', payload.replace('[4,5]', '[4,99]')],
  ['encoded differently', payload.replace('"Guide"', '"<b>"')]
])('fails on a payload %s', (_, unreadable) => {
  expect(() => comparablePayload(unreadable)).toThrow();
});
