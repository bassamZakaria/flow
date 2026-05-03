import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useBulkSelection } from './use-bulk-selection';

describe('useBulkSelection', () => {
  it('toggles a single uuid in and out of the set', () => {
    const { result } = renderHook(() => useBulkSelection());
    expect(result.current.size).toBe(0);
    act(() => result.current.toggle('t-1'));
    expect(result.current.size).toBe(1);
    expect(result.current.has('t-1')).toBe(true);
    act(() => result.current.toggle('t-1'));
    expect(result.current.size).toBe(0);
  });

  it('selectRange selects every uuid between the last anchor and the target (inclusive)', () => {
    const { result } = renderHook(() => useBulkSelection());
    const order = ['t-1', 't-2', 't-3', 't-4', 't-5'];

    // Anchor at t-2, range to t-4 ⇒ select t-2, t-3, t-4.
    act(() => result.current.toggle('t-2'));
    act(() => result.current.selectRange('t-4', order));
    expect([...result.current.selected].sort()).toEqual(['t-2', 't-3', 't-4']);
  });

  it('selectRange works in reverse direction (anchor after target)', () => {
    const { result } = renderHook(() => useBulkSelection());
    const order = ['t-1', 't-2', 't-3', 't-4'];

    act(() => result.current.toggle('t-4'));
    act(() => result.current.selectRange('t-2', order));
    expect([...result.current.selected].sort()).toEqual(['t-2', 't-3', 't-4']);
  });

  it('clear empties the selection and drops the anchor', () => {
    const { result } = renderHook(() => useBulkSelection());
    act(() => result.current.toggle('t-1'));
    act(() => result.current.toggle('t-2'));
    expect(result.current.size).toBe(2);
    act(() => result.current.clear());
    expect(result.current.size).toBe(0);
  });

  it('replace sets the selection wholesale', () => {
    const { result } = renderHook(() => useBulkSelection());
    act(() => result.current.replace(['t-1', 't-2', 't-3']));
    expect(result.current.size).toBe(3);
  });
});
