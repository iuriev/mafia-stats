// Размер элемента через ResizeObserver (для SVG-графиков).
import { useCallback, useState } from 'react';

export interface Size {
  width: number;
  height: number;
}

/** const [ref, {width, height}] = useSize<SVGSVGElement>() */
export function useSize<T extends Element>(): [(el: T | null) => void, Size] {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      const width = (el as unknown as HTMLElement).clientWidth || r.width;
      const height = (el as unknown as HTMLElement).clientHeight || r.height;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}
