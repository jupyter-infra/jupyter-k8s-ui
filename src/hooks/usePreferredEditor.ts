import { useState } from 'react';
import { isEditor, type Editor } from '../constants/editors';

// The editor the viewer last opened a workspace of this cluster with, kept in this browser.
const storageKey = (clusterName: string) => `remote-editor:${clusterName}`;

// Read on every render, so a cluster name that arrives after the first render is honored; a stored value naming no
// known editor reads as none.
export function usePreferredEditor(clusterName: string | undefined): [Editor | undefined, (editor: Editor) => void] {
  const [, rerender] = useState(0);
  const stored = clusterName === undefined ? null : localStorage.getItem(storageKey(clusterName));
  const setEditor = (editor: Editor) => {
    if (clusterName === undefined) return;
    localStorage.setItem(storageKey(clusterName), editor);
    rerender((n) => n + 1);
  };
  return [isEditor(stored) ? stored : undefined, setEditor];
}
