import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MOBILE_QUERY, useIsMobile } from '../hooks/useIsMobile';
import { useMedia } from './media';

const setMobile = (v: boolean) => act(() => (globalThis as unknown as { __setMobile: (v: boolean) => void }).__setMobile(v));

describe('стор мобильной раскладки', () => {
  it('следит за matchMedia; useIsMobile — обёртка', () => {
    expect(MOBILE_QUERY).toBe('(max-width:900px)');
    setMobile(false);
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
    setMobile(true);
    expect(result.current).toBe(true);
    expect(useMedia.getState().mobile).toBe(true);
    setMobile(false);
    expect(result.current).toBe(false);
  });
});
