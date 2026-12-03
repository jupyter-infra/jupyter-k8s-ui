// The desktop editors that open a workspace over SSH through the kubectl-workspace plugin, in the order the controls
// offer them. The editor buttons, the setup dialog and the commands all read this list, so adding an editor is one entry
// here and its logo in components/icons/editorIcon.tsx. An entry's key is the URL scheme the editor registers, the
// start of its Remote-SSH link, `<key>://vscode-remote/ssh-remote+<alias>/...`, and of the link to an extension's page
// inside it; it is also the plugin's --editor value.

interface EditorInfo {
  name: string;
  downloadUrl: string;
  // The identifier of the editor's Remote-SSH extension in the editor's extension gallery; the extension is
  // installed separately from the editor.
  extensionId: string;
}

const editors = {
  vscode: { name: 'VS Code', downloadUrl: 'https://code.visualstudio.com/', extensionId: 'ms-vscode-remote.remote-ssh' },
  cursor: { name: 'Cursor', downloadUrl: 'https://cursor.com/', extensionId: 'anysphere.remote-ssh' },
  kiro: { name: 'Kiro', downloadUrl: 'https://kiro.dev/', extensionId: 'jeanp413.open-remote-ssh' },
} satisfies Record<string, EditorInfo>;

export type Editor = keyof typeof editors;
export const EDITOR_INFO: Record<Editor, EditorInfo> = editors;
export const EDITORS: readonly Editor[] = Object.keys(editors) as Editor[];
