import { describe, expect, test } from 'bun:test';
import { sortKeysDeep } from '../../scripts/gen-crd';

describe('sortKeysDeep', () => {
  // A cluster returns schema keys in Go struct order; the operator's CRD YAML lists them
  // alphabetically. The vendored output must not depend on which one it was read from.
  test('sorts keys at every depth, including inside arrays, and keeps array order', () => {
    const fromCluster = {
      type: 'object',
      description: 'd',
      properties: { b: { type: 'string', enum: ['Public', 'OwnerOnly'] }, a: { type: ['integer', 'string'] } },
      anyOf: [{ required: ['z', 'y'], type: 'object' }],
    };
    const sorted = sortKeysDeep(fromCluster);
    expect(JSON.stringify(sorted)).toBe(
      JSON.stringify({
        anyOf: [{ required: ['z', 'y'], type: 'object' }],
        description: 'd',
        properties: { a: { type: ['integer', 'string'] }, b: { enum: ['Public', 'OwnerOnly'], type: 'string' } },
        type: 'object',
      }),
    );
  });
});
