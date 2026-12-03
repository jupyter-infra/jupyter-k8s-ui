import type { ComponentType, ReactNode, SVGProps } from 'react';
import type { Editor } from '../../constants';
import CursorOnLight from '../../assets/logos/cursor-on-light.svg?react';
import CursorOnDark from '../../assets/logos/cursor-on-dark.svg?react';
import { sharedLogo, type SharedLogo } from './sharedLogo';
import styles from './editorIcon.module.css';

type InlineLogo = ComponentType<SVGProps<SVGSVGElement>>;

// VS Code's and Kiro's logo files carry element ids, so their copies refer to one shared definition. Cursor's kit has one
// cube per background and no ids, so both are inlined and the theme shows one.
const EDITOR_LOGOS: Record<Editor, { shared: SharedLogo } | { onLight: InlineLogo; onDark: InlineLogo }> = {
  vscode: { shared: 'vscode' },
  cursor: { onLight: CursorOnLight, onDark: CursorOnDark },
  kiro: { shared: 'kiro' },
};

// The logo on an editor's open control.
export function editorIcon(editor: Editor, size = 18): ReactNode {
  const logo = EDITOR_LOGOS[editor];
  if ('shared' in logo) return sharedLogo(logo.shared, size);
  const { onLight: OnLight, onDark: OnDark } = logo;
  const box = { width: size, height: size, 'aria-hidden': true, focusable: 'false' } as const;
  return (
    <>
      <OnLight {...box} className={styles.onLight} />
      <OnDark {...box} className={styles.onDark} />
    </>
  );
}
