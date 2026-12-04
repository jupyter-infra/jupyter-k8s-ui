import { describe, test, expect, mock, jest, afterEach } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { useCopyToClipboard } from './useCopyToClipboard';

afterEach(() => {
  jest.useRealTimers();
});

describe('useCopyToClipboard', () => {
  test('a copy puts the text on the clipboard, reports copied, and returns to idle after resetMs', async () => {
    const { result, unmount } = renderHook(() => useCopyToClipboard(20));
    expect(result.current[0]).toBe('idle');

    await act(() => result.current[1]('ssh ws.ns.cluster.jk8s'));
    expect(result.current[0]).toBe('copied');
    expect(await navigator.clipboard.readText()).toBe('ssh ws.ns.cluster.jk8s');

    await act(() => new Promise((r) => setTimeout(r, 40)));
    expect(result.current[0]).toBe('idle');
    unmount();
  });

  test('a second copy inside resetMs keeps the outcome for a full resetMs after it', async () => {
    jest.useFakeTimers();
    const { result, unmount } = renderHook(() => useCopyToClipboard());
    await act(() => result.current[1]('first'));
    act(() => jest.advanceTimersByTime(1500));
    await act(() => result.current[1]('second'));
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current[0]).toBe('copied');
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current[0]).toBe('idle');
    unmount();
  });

  // Over plain HTTP there is no navigator.clipboard; execCommand only works inside the click, so the fallback
  // has to run before copy() first yields.
  test.each([
    ['copies inside the click and reports copied', true, 'copied'],
    ['reports a copy the browser refused', false, 'failed'],
  ])('without the clipboard API the selection fallback %s', async (_label, accepted, expected) => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const execCommand = mock(() => accepted);
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    try {
      const { result, unmount } = renderHook(() => useCopyToClipboard(20));
      let pending!: Promise<void>;
      act(() => {
        pending = result.current[1]('ssh ws.ns.cluster.jk8s');
      });
      expect(execCommand).toHaveBeenCalledWith('copy');
      await act(() => pending);
      expect(result.current[0]).toBe(expected);
      unmount();
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard;
      delete (document as { execCommand?: unknown }).execCommand;
    }
  });

  test('the selection fallback copies exactly the text, removes its node and puts the selection back', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const selection = document.getSelection()!;
    const selected = document.createElement('p');
    selected.textContent = 'selected by the user';
    document.body.appendChild(selected);
    const range = document.createRange();
    range.selectNodeContents(selected);
    selection.removeAllRanges();
    selection.addRange(range);
    let copied = '';
    const execCommand = () => {
      copied = selection.toString();
      return true;
    };
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    try {
      const { result, unmount } = renderHook(() => useCopyToClipboard(20));
      await act(() => result.current[1]('ssh ws.ns.cluster.jk8s'));
      expect(copied).toBe('ssh ws.ns.cluster.jk8s');
      expect(document.querySelectorAll('pre').length).toBe(0);
      expect(selection.toString()).toBe('selected by the user');
      unmount();
    } finally {
      selection.removeAllRanges();
      selected.remove();
      delete (navigator as { clipboard?: unknown }).clipboard;
      delete (document as { execCommand?: unknown }).execCommand;
    }
  });
});
