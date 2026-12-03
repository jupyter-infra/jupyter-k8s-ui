import { describe, test, expect, beforeEach } from 'bun:test';
import { render, screen, cleanup } from '@testing-library/react';
import { getAppTypeLogo } from './appTypeLogo';

// getAppTypeLogo is a lookup table with a non-obvious key transform (normalize: lowercase,
// strip -/_/space). Each case here fails for a distinct reason: the branded SVG carries a
// `app-type-logo-svg` testid, the neutral fallback (<Apps/>) does NOT — so its presence is
// the observable difference between "logo resolved" and "fell back".
function hasBrandedLogo(appType?: string): boolean {
  render(<div>{getAppTypeLogo(appType)}</div>);
  return screen.queryByTestId('app-type-logo-svg') !== null;
}

describe('getAppTypeLogo', () => {
  beforeEach(cleanup);

  test.each(['jupyter', 'jupyterlab', 'vscode'])('exact registry key %p resolves to the branded logo', (appType) => {
    expect(hasBrandedLogo(appType)).toBe(true);
  });

  test.each(['jupyter-lab', 'jupyter_lab', 'JupyterLab', 'Jupyter Lab', 'JUPYTER', 'VS Code'])(
    'normalized variant %p resolves to the same branded logo (not the fallback)',
    (appType) => {
      expect(hasBrandedLogo(appType)).toBe(true);
    },
  );

  test.each([undefined, '', 'code-server', 'rstudio'])('unknown / unset appType %p falls back to the neutral icon', (appType) => {
    expect(hasBrandedLogo(appType)).toBe(false);
  });

  // The VS Code file carries element ids, so a copy refers to the one definition instead of repeating them.
  test('the vscode logo is a reference to its shared definition at the size asked for, under the same test id', () => {
    render(<div>{getAppTypeLogo('vscode', 36)}</div>);
    const logo = screen.getByTestId('app-type-logo-svg');
    const use = logo.firstElementChild!;
    const drawn = [logo.getAttribute('width'), logo.getAttribute('height'), use.tagName.toLowerCase(), use.getAttribute('href'), use.getAttribute('width')];
    expect(drawn).toEqual(['36', '36', 'use', '#logo-vscode', '36']);
  });

  test('the Jupyter logo stays inline, where it takes its color from the page', () => {
    render(<div>{getAppTypeLogo('jupyterlab')}</div>);
    expect(screen.getByTestId('app-type-logo-svg').querySelectorAll('use').length).toBe(0);
  });
});
