import { expect, it } from 'vitest';
import {
  assertMovedIntegrationConfig,
  movedIntegrationHint
} from '../build/config/moved-integrations';

const PACKAGE = /@kirchdev\/duxt-api-reference/;

it('names the package a moved section type or flavor lives in', () => {
  expect(movedIntegrationHint('sectionType', 'openapi')).toMatch(PACKAGE);
  expect(movedIntegrationHint('sourceFlavor', 'tfplugindocs')).toMatch(
    /@kirchdev\/duxt-tfplugindocs/
  );
  expect(movedIntegrationHint('sectionType', 'changelog')).toBe('');
});

it.each([
  ['openapi', { openapi: { exampleDepth: 2 } }],
  ['requestSamples', { requestSamples: { curl: true } }],
  ['sampleLanguages', { sampleLanguages: ['curl'] }],
  [
    'landing.showcase',
    { landing: { showcase: [{ demo: { type: 'operation' } }] } }
  ]
])('refuses %s on a site without the API reference', (key, config) => {
  expect(() => assertMovedIntegrationConfig(config)).toThrow(
    new RegExp(
      `${key.replace('.', '\\.')}[\\s\\S]*@kirchdev/duxt-api-reference`
    )
  );
});

it('accepts the same config once the API reference registered its types', () => {
  expect(() =>
    assertMovedIntegrationConfig({
      sectionTypes: { openapi: {} },
      openapi: { exampleDepth: 2 },
      requestSamples: {},
      sampleLanguages: [],
      landing: { showcase: [{ demo: { type: 'operation' } }] }
    })
  ).not.toThrow();
});

it('leaves a core-only site without API settings alone', () => {
  expect(() =>
    assertMovedIntegrationConfig({
      landing: { showcase: [{ demo: { type: 'code' } }, undefined] }
    })
  ).not.toThrow();
  expect(() => assertMovedIntegrationConfig()).not.toThrow();
});
