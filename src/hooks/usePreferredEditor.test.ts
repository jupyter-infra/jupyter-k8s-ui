import { describe, test, expect, beforeEach } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { getPreferredEditor, setPreferredEditor, usePreferredEditor } from './usePreferredEditor';

beforeEach(() => {
  localStorage.clear();
});

describe('usePreferredEditor', () => {
  test('VS Code until chosen; a choice reaches every reader and this browser', () => {
    const first = renderHook(() => usePreferredEditor());
    const second = renderHook(() => usePreferredEditor());
    expect(first.result.current).toBe('vscode');
    act(() => setPreferredEditor('kiro'));
    expect(first.result.current).toBe('kiro');
    expect(second.result.current).toBe('kiro');
    expect(localStorage.getItem('remote-editor')).toBe('kiro');
    expect(getPreferredEditor()).toBe('kiro');
  });

  // A value this build does not know, from an older or newer build or a hand edit, reads as the default.
  test('a stored value naming no known editor reads as VS Code', () => {
    localStorage.setItem('remote-editor', 'zed');
    const { result } = renderHook(() => usePreferredEditor());
    expect(result.current).toBe('vscode');
  });

  test('a change made in another tab is picked up through the storage event', () => {
    const { result } = renderHook(() => usePreferredEditor());
    localStorage.setItem('remote-editor', 'cursor');
    act(() => {
      window.dispatchEvent(new Event('storage'));
    });
    expect(result.current).toBe('cursor');
  });
});
