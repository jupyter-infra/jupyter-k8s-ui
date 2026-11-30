import { useSyncExternalStore } from 'react';
import { DEFAULT_EDITOR, isEditor, type Editor } from '../constants/editors';

// The editor the viewer opens workspaces with, a setting of this browser chosen in the profile menu; VS Code until
// chosen. Every reader re-renders on a change, in this tab through the listeners and in other tabs through the
// storage event.
const STORAGE_KEY = 'remote-editor';
const listeners = new Set<() => void>();

export function getPreferredEditor(): Editor {
  const stored = localStorage.getItem(STORAGE_KEY);
  return isEditor(stored) ? stored : DEFAULT_EDITOR;
}

export function setPreferredEditor(editor: Editor): void {
  localStorage.setItem(STORAGE_KEY, editor);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function usePreferredEditor(): Editor {
  return useSyncExternalStore(subscribe, getPreferredEditor, getPreferredEditor);
}
