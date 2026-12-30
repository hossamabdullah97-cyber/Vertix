import { useEffect, useRef, useState } from 'react';
import { WORKSPACE_PARAM } from './workspaces';

/** The page the address names, whatever is open on it: its path, and the workspace it is in. */
const pageNow = () => `${window.location.pathname} ${new URLSearchParams(window.location.search).get(WORKSPACE_PARAM) ?? ''}`;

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
    const page = pageNow();
    const back = () => {
      there = false;
      close.current();
      setTaken((n) => n + 1);
    };
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      // Closed by its own button: its step goes too, unless the page itself is being left (another workspace is another page).
      if (there && pageNow() === page && (window.history.state as { over?: boolean } | null)?.over) window.history.back();
    };
  }, [open, taken]);
}
