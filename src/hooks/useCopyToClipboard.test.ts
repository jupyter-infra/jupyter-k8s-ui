import { describe, test, expect, mock, spyOn, afterEach } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { useCopyToClipboard } from './useCopyToClipboard';

afterEach(() => {
  mock.restore();
});

describe('useCopyToClipboard', () => {
  test('a copy puts the text on the clipboard, reports copied, and returns to idle after resetMs', async () => {
    const { result } = renderHook(() => useCopyToClipboard(20));
    expect(result.current[0]).toBe('idle');

    await act(() => result.current[1]('ssh ws.ns.cluster.jk8s'));
    expect(result.current[0]).toBe('copied');
    expect(await navigator.clipboard.readText()).toBe('ssh ws.ns.cluster.jk8s');

    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(result.current[0]).toBe('idle');
  });

  // Over plain HTTP there is no navigator.clipboard, so the access throws before any await; execCommand only
  // works inside the click, so the fallback has to run before copy() first yields.
  test('without the clipboard API the selection fallback copies inside the click and reports copied', async () => {
    spyOn(navigator.clipboard, 'writeText').mockImplementationOnce(() => {
      throw new TypeError("Cannot read properties of undefined (reading 'writeText')");
    });
    const execCommand = mock(() => true);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    try {
      const { result } = renderHook(() => useCopyToClipboard());
      let pending!: Promise<void>;
      act(() => {
        pending = result.current[1]('ssh ws.ns.cluster.jk8s');
      });
      expect(execCommand).toHaveBeenCalledWith('copy');
      await act(() => pending);
      expect(result.current[0]).toBe('copied');
    } finally {
      delete (document as { execCommand?: unknown }).execCommand;
    }
  });
});
