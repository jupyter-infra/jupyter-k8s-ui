import type { ReactNode } from 'react';

// The logo files that carry element ids. LogoDefinitions draws each one once for the whole page, under the id here.
const ids = { vscode: 'logo-vscode', kiro: 'logo-kiro' } as const;

export type SharedLogo = keyof typeof ids;

export const sharedLogoId = (logo: SharedLogo): string => ids[logo];

// One copy of such a logo: a reference to its one definition, so the ids inside the file appear once in the page however
// many copies it shows. An image of the file would keep them apart too, but WebKit draws a mask or a filter inside an
// image at half the resolution on a high-density screen.
export function sharedLogo(logo: SharedLogo, size: number, testId?: string): ReactNode {
  return (
    <svg width={size} height={size} aria-hidden="true" focusable="false" data-testid={testId}>
      <use href={`#${ids[logo]}`} width={size} height={size} />
    </svg>
  );
}
