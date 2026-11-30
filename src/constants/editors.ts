// The desktop editors that open a workspace over SSH through the kubectl-workspace plugin. The open menu, the setup
// dialog and the links all read this list, so adding an editor is one entry here.

export type Editor = 'vscode' | 'cursor' | 'kiro';

export interface EditorInfo {
  name: string;
  // The URL scheme the editor registers for its Remote-SSH link, `<scheme>://vscode-remote/ssh-remote+<alias>/...`.
  scheme: string;
  downloadUrl: string;
  // The Remote - SSH extension, for an editor that installs it separately from the editor itself.
  extensionUrl?: string;
}

// Default order; the first entry is the editor offered before the viewer has chosen one.
export const EDITORS: readonly Editor[] = ['vscode', 'cursor', 'kiro'];
export const DEFAULT_EDITOR: Editor = 'vscode';

export const EDITOR_INFO: Record<Editor, EditorInfo> = {
  vscode: {
    name: 'VS Code',
    scheme: 'vscode',
    downloadUrl: 'https://code.visualstudio.com/',
    extensionUrl: 'https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh',
  },
  cursor: { name: 'Cursor', scheme: 'cursor', downloadUrl: 'https://cursor.com/' },
  kiro: { name: 'Kiro', scheme: 'kiro', downloadUrl: 'https://kiro.dev/' },
};

export function isEditor(value: unknown): value is Editor {
  return typeof value === 'string' && (EDITORS as readonly string[]).includes(value);
}
