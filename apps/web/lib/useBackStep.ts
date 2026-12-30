import { useEffect, useRef, useState } from 'react';

/**
 * Pages opened over a page, which the browser's (or the phone's) Back should
 * leave one at a time: while any is open there is one step more in the
 * history. Back takes that step and closes one; if something is still open,
 * another step is put in its place. Closed by a button of its own, the step
 * goes with it.
 */
export function useBackSteps(open: boolean, onBack: () => void) {
  const close = useRef(onBack);
  close.current = onBack;
  const [taken, setTaken] = useState(0);
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ ...window.history.state, over: true }, '');
    let there = true;
    const back = () => {
      there = false;
      close.current();
      setTaken((n) => n + 1);
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      // Closed by its own button: its step goes too, unless the page itself is being left.
      if (there && (window.history.state as { over?: boolean } | null)?.over) window.history.back();
    };
  }, [open, taken]);
}
