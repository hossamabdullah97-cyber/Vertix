'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { buzz, chipDevice, scanProblem, urlOnChip, type ChipDevice, type ScanProblem } from '@/lib/nfc';

/** How long without a chip before the page suggests what may be in the way. */
const SLOW_MS = 12_000;

export interface ReadChip {
  serial: string;
  /** The address already on it. */
  url: string | null;
}

/**
 * Listens for chips held to the phone, one after another, until stopped.
 *
 * Every outcome reaches the screen: that it is asking for permission, that it
 * is listening, that a chip was felt but not read, that none came for a
 * while. Listening goes on after a bad read, so holding the card again is all
 * it takes.
 */
export function useChipReader(onChip: (chip: ReadChip) => void) {
  const [device, setDevice] = useState<ChipDevice | null>(null);
  const [state, setState] = useState<'off' | 'asking' | 'listening'>('off');
  const [problem, setProblem] = useState<ScanProblem | null>(null);
  /** A chip was felt but could not be read; cleared by the next good read. */
  const [badRead, setBadRead] = useState(false);
  const [slow, setSlow] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const reader = useRef<NDEFReader | null>(null);
  // In a ref, so what the page does with a chip can change without listening afresh.
  const handler = useRef(onChip);
  handler.current = onChip;

  useEffect(() => {
    // The server has no phone to ask.
    setDevice(chipDevice(window, navigator));
    return () => abort.current?.abort();
  }, []);

  useEffect(() => {
    if (state !== 'listening' || slow) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [state, slow, badRead]);

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    reader.current = null;
    setState('off');
    setSlow(false);
    setBadRead(false);
  }, []);

  const start = useCallback(async () => {
    abort.current?.abort();
    const mine = new AbortController();
    abort.current = mine;
    setProblem(null);
    setBadRead(false);
    setSlow(false);
    setState('asking');
    try {
      const r = new NDEFReader();
      r.addEventListener('reading', (e) => {
        if (mine.signal.aborted) return;
        setBadRead(false);
        setSlow(false);
        handler.current({ serial: e.serialNumber, url: urlOnChip(e.message) });
      });
      r.addEventListener('readingerror', () => {
        if (mine.signal.aborted) return;
        buzz('bad');
        setBadRead(true);
      });
      await r.scan({ signal: mine.signal });
      if (mine.signal.aborted) return;
      reader.current = r;
      setState('listening');
    } catch (e) {
      if (mine.signal.aborted) return;
      setProblem(scanProblem(e));
      setState('off');
    }
  }, []);

  /** Puts an address on the chip at the phone now. False when it moved away, or takes no writing. */
  const write = useCallback(async (url: string): Promise<boolean> => {
    if (!reader.current) return false;
    // Without a chip in reach the browser waits for one; this asks for it on screen instead.
    const late = new AbortController();
    const timer = setTimeout(() => late.abort(), 4000);
    try {
      await reader.current.write({ records: [{ recordType: 'url', data: url }] }, { overwrite: true, signal: late.signal });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  return { device, state, problem, badRead, slow, start, stop, write };
}
