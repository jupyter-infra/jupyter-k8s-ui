import { describe, test, expect, beforeEach } from 'bun:test';
import { render, cleanup } from '@testing-library/react';
import vscodeFile from '../../assets/logos/vscode.svg';
import kiroFile from '../../assets/logos/kiro.svg';
import { LogoDefinitions } from './LogoDefinitions';

describe('LogoDefinitions', () => {
  beforeEach(cleanup);

  test('holds one definition per shared logo, in an element that takes no room and is not hidden', () => {
    const { container } = render(<LogoDefinitions />);
    const holder = container.firstElementChild!;
    expect(Array.from(holder.children, (definition) => definition.id)).toEqual(['logo-vscode', 'logo-kiro']);
    expect([holder.getAttribute('width'), holder.getAttribute('height'), holder.getAttribute('aria-hidden')]).toEqual(['0', '0', 'true']);
    const style = (holder as HTMLElement).style;
    expect([style.position, style.display, style.visibility]).toEqual(['absolute', '', '']);
  });

  // The definitions share one document, so an id used by two logo files would point both at the first.
  test('no element id appears in two of the logo files or equals a definition id', async () => {
    const texts = await Promise.all([vscodeFile, kiroFile].map((file) => Bun.file(file).text()));
    const ids = texts.flatMap((text) => Array.from(text.matchAll(/\sid="([^"]+)"/g), (match) => match[1]));
    expect(ids.length > 0).toBe(true);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index || id === 'logo-vscode' || id === 'logo-kiro')).toEqual([]);
  });
});
