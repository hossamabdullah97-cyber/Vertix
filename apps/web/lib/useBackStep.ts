import { useEffect, useRef } from 'react';

/**
 * Something opened over the page that the phone's Back should close: a step
 * is added to the history as it opens, and taken off when it is closed
 * another way.
 */
export function useBackStep(open: boolean, onBack: () => void) {
  const close = useRef(onBack);
  close.current = onBack;
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...window.history.state, over: true }, '');
    let there = true;
    const back = () => {
      there = false;
      close.current();
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      // Closed by its own button: its step goes too, unless the page itself is being left.
      if (there && (window.history.state as { over?: boolean } | null)?.over) window.history.back();
    };
  }, [open]);
}
