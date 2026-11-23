import { useCallback, useEffect, useRef, useState } from 'react';

// Copies text and reports `copied` for `resetMs`, the time a copy button shows its confirmation.
export function useCopyToClipboard(resetMs = 2000): [copied: boolean, copy: (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(
    async (text: string) => {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), resetMs);
    },
    [resetMs],
  );
  return [copied, copy];
}
