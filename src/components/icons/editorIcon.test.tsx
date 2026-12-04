import { describe, test, expect, beforeEach } from 'bun:test';
import { render, cleanup } from '@testing-library/react';
import { editorIcon } from './editorIcon';

describe('editorIcon', () => {
  beforeEach(cleanup);

  // Both logo files carry element ids, so a copy refers to the one definition instead of repeating them.
  test.each([
    ['vscode', '#logo-vscode'],
    ['kiro', '#logo-kiro'],
  ] as const)('the %s logo is one reference to its shared definition, at the size asked for', (editor, definition) => {
    const { container } = render(<div>{editorIcon(editor, 16)}</div>);
    const drawn = Array.from(container.firstElementChild!.children, (svg) => [
      svg.tagName.toLowerCase(),
      svg.getAttribute('width'),
      svg.getAttribute('height'),
      svg.getAttribute('aria-hidden'),
      Array.from(
        svg.children,
        (child) => `${child.tagName.toLowerCase()} ${child.getAttribute('href')} ${child.getAttribute('width')}x${child.getAttribute('height')}`,
      ).join(),
    ]);
    expect(drawn).toEqual([['svg', '16', '16', 'true', `use ${definition} 16x16`]]);
    expect(container.querySelectorAll('[id]').length).toBe(0);
  });
});
