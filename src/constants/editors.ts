// The desktop editors that open a workspace over SSH through the kubectl-workspace plugin, in the order the controls
// offer them. The open menu, the setup dialog and the links all read this list, so adding an editor is one entry here.

export interface EditorInfo {
  name: string;
  // The URL scheme the editor registers for its Remote-SSH link, `<scheme>://vscode-remote/ssh-remote+<alias>/...`.
  scheme: string;
  downloadUrl: string;
  // The editor's Remote-SSH extension, installed separately from the editor: its identifier in the editor's
  // extension gallery, and its page where the gallery has a public one.
  extension: { id: string; url?: string };
}

const editors = {
  vscode: {
    name: 'VS Code',
    scheme: 'vscode',
    downloadUrl: 'https://code.visualstudio.com/',
    extension: { id: 'ms-vscode-remote.remote-ssh', url: 'https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh' },
  },
  cursor: { name: 'Cursor', scheme: 'cursor', downloadUrl: 'https://cursor.com/', extension: { id: 'anysphere.remote-ssh' } },
  kiro: {
    name: 'Kiro',
    scheme: 'kiro',
    downloadUrl: 'https://kiro.dev/',
    extension: { id: 'jeanp413.open-remote-ssh', url: 'https://open-vsx.org/extension/jeanp413/open-remote-ssh' },
  },
} satisfies Record<string, EditorInfo>;

export type Editor = keyof typeof editors;
export const EDITOR_INFO: Record<Editor, EditorInfo> = editors;
export const EDITORS: readonly Editor[] = Object.keys(editors) as Editor[];
// The primary of an app without a browser UI, and the editor the setup dialog opens when none was clicked.
export const DEFAULT_EDITOR: Editor = 'vscode';
