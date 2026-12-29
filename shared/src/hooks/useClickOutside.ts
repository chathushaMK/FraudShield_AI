import { useEffect, type RefObject } from 'react';

/** Calls `handler` on outside clicks or Escape while `enabled`. */
export function useClickOutside(ref: RefObject<HTMLElement | null>, handler: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return undefined;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) handler();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handler();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, handler, enabled]);
}
