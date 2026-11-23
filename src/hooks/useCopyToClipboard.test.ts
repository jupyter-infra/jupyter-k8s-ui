import { describe, test, expect } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { useCopyToClipboard } from './useCopyToClipboard';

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
});
