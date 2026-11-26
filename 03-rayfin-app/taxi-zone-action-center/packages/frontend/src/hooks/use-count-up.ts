import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * Animates a number to `target`, starting from `initial` on mount and from the
 * previous value afterwards. Instant when reduced motion is preferred.
 */
export function useCountUp(target: number, duration = 800, initial = 0) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : initial);
  const from = useRef(reduced ? target : initial);
  const frame = useRef(0);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const start = Number.isFinite(from.current) ? from.current : target;
    if (reduced || start === target) {
      from.current = target;
      frame.current = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame.current);
    }
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = start + (target - start) * eased;
      from.current = next;
      setValue(next);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [target, duration, reduced]);

  return Number.isFinite(target) ? value : target;
}
