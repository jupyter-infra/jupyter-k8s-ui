import { describe, test, expect, beforeEach, spyOn } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { usePreferredEditor } from './usePreferredEditor';

beforeEach(() => {
  localStorage.clear();
});

describe('usePreferredEditor', () => {
  test('starts without a choice, remembers the editor per cluster, and honors a cluster name that arrives later', () => {
    const { result, rerender } = renderHook(({ cluster }: { cluster: string | undefined }) => usePreferredEditor(cluster), {
      initialProps: { cluster: undefined as string | undefined },
    });
    expect(result.current[0]).toBeUndefined();
    rerender({ cluster: 'eks-demo' });
    act(() => result.current[1]('kiro'));
    expect(result.current[0]).toBe('kiro');
    expect(localStorage.getItem('remote-editor:eks-demo')).toBe('kiro');
    rerender({ cluster: 'other' });
    expect(result.current[0]).toBeUndefined();
  });

  test('a stored value naming no known editor reads as no choice', () => {
    localStorage.setItem('remote-editor:eks-demo', 'zed');
    const { result } = renderHook(() => usePreferredEditor('eks-demo'));
    expect(result.current[0]).toBeUndefined();
  });

  test('without a cluster name nothing is stored', () => {
    const setItem = spyOn(localStorage, 'setItem');
    try {
      const { result } = renderHook(() => usePreferredEditor(undefined));
      act(() => result.current[1]('cursor'));
      expect(result.current[0]).toBeUndefined();
      expect(setItem).not.toHaveBeenCalled();
    } finally {
      setItem.mockRestore();
    }
  });
});
