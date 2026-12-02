import type { ComponentType, ReactNode, SVGProps } from 'react';
import type { Editor } from '../../constants';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';
import CursorOnLight from '../../assets/logos/cursor-on-light.svg?react';
import CursorOnDark from '../../assets/logos/cursor-on-dark.svg?react';
import KiroLogo from '../../assets/logos/kiro.svg?react';
import styles from './editorIcon.module.css';

type Logo = ComponentType<SVGProps<SVGSVGElement>>;

// Each editor's logo for a light and for a dark background. Cursor's kit has one cube per background; the other two
// carry their own colors.
const EDITOR_LOGOS: Record<Editor, { onLight: Logo; onDark: Logo }> = {
  vscode: { onLight: VSCodeLogo, onDark: VSCodeLogo },
  cursor: { onLight: CursorOnLight, onDark: CursorOnDark },
  kiro: { onLight: KiroLogo, onDark: KiroLogo },
};

// The logo on an editor's open control.
export function editorIcon(editor: Editor, size = 18): ReactNode {
  const { onLight: OnLight, onDark: OnDark } = EDITOR_LOGOS[editor];
  const box = { width: size, height: size, 'aria-hidden': true, focusable: 'false' } as const;
  if (OnLight === OnDark) return <OnLight {...box} />;
  return (
    <>
      <OnLight {...box} className={styles.onLight} />
      <OnDark {...box} className={styles.onDark} />
    </>
  );
}
