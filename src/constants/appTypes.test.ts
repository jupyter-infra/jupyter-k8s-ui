import { describe, test, expect } from 'bun:test';
import { hasBrowserUI } from './appTypes';

describe('hasBrowserUI', () => {
  test.each([
    ['vscode', false],
    ['VS Code', false],
    ['jupyterlab', true],
    ['code-server', true],
    [undefined, true],
  ])('%p -> %p', (appType, expected) => {
    expect(hasBrowserUI(appType)).toBe(expected);
  });
});
