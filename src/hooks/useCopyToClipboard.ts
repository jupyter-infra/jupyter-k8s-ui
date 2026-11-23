import { useCallback, useEffect, useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';

// Writes text to the clipboard and reports the outcome for `resetMs`, the time a copy button shows it.
export function useCopyToClipboard(resetMs = 2000): [state: CopyState, copy: (text: string) => Promise<void>] {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const copy = useCallback(
    async (text: string) => {
      const written = await writeClipboard(text);
      // The component may have unmounted during the write; a timer armed now would outlive the cleanup above.
      if (!mounted.current) return;
      setState(written ? 'copied' : 'failed');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState('idle'), resetMs);
    },
    [resetMs],
  );
  return [state, copy];
}

// The clipboard API exists only in secure contexts (HTTPS or localhost); over plain HTTP the access throws
// synchronously, still inside the click, where execCommand can copy a selection. A write the API refuses is
// reported as failed.
async function writeClipboard(text: string): Promise<boolean> {
  let pending: Promise<void>;
  try {
    pending = navigator.clipboard.writeText(text);
  } catch {
    return copyThroughSelection(text);
  }
  try {
    await pending;
    return true;
  } catch {
    return false;
  }
}

function copyThroughSelection(text: string): boolean {
  if (typeof document.execCommand !== 'function') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
