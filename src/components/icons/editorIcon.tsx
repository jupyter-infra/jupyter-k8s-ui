import type { ReactNode } from 'react';
import { OpenInNew } from '@mui/icons-material';
import type { Editor } from '../../constants';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';

// The icon of an open control for an editor: VS Code's own mark, the one editor logo the app ships, else the
// arrow of a link that opens elsewhere.
export function editorIcon(editor: Editor): ReactNode {
  return editor === 'vscode' ? <VSCodeLogo width={18} height={18} aria-hidden="true" focusable="false" /> : <OpenInNew fontSize="small" />;
}
