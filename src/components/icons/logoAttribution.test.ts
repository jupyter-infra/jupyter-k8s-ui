import { describe, test, expect } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LOGOS = join(import.meta.dir, '../../assets/logos');

describe('logo attribution', () => {
  test('ATTRIBUTION.md names every logo file in the folder, and no file that is not there', () => {
    const files = readdirSync(LOGOS)
      .filter((name) => name.endsWith('.svg'))
      .sort();
    const table = readFileSync(join(LOGOS, 'ATTRIBUTION.md'), 'utf8');
    const named = [...new Set(Array.from(table.matchAll(/`([^`]+\.svg)`/g), (match) => match[1]))].sort();
    expect(named).toEqual(files);
  });
});
