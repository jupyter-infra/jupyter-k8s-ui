import { useCallback, useEffect, useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';

// Writes text to the clipboard and reports the outcome for `resetMs`, the time a copy button shows it.
export function useCopyToClipboard(resetMs = 2000): [state: CopyState, copy: (text: string) => Promise<void>] {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(
    async (text: string) => {
      setState((await writeClipboard(text)) ? 'copied' : 'failed');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState('idle'), resetMs);
    },
    [resetMs],
  );
  return [state, copy];
}

// The clipboard API exists only in secure contexts (HTTPS or localhost); over plain HTTP the text is copied
// from a selection, which only works inside the click. A write the API refuses is reported as failed.
async function writeClipboard(text: string): Promise<boolean> {
  if (!navigator.clipboard) return copyThroughSelection(text);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// The text is selected in a node that takes no focus, so a dialog's focus trap leaves it alone and the clicked
// button keeps focus; the user's own selection is put back afterwards.
function copyThroughSelection(text: string): boolean {
  const selection = document.getSelection();
  if (!selection) return false;
  const previous = Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i));
  const node = document.createElement('pre');
  node.textContent = text;
  node.style.position = 'fixed';
  node.style.opacity = '0';
  document.body.appendChild(node);
  const range = document.createRange();
  range.selectNodeContents(node);
  selection.removeAllRanges();
  selection.addRange(range);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    node.remove();
    selection.removeAllRanges();
    for (const r of previous) selection.addRange(r);
  }
}
