'use client';

import { useEffect, useRef } from 'react';
import { toApp, useFromApp } from '@/lib/app-bridge';
import { getToken } from '@/lib/client';
import { readCardPhoto, scanAvailable } from '@/lib/read-card';

/**
 * Reads a photo of a paper card for the phone app, the way this site reads
 * one (its QR code, then the server when it can, then here on the phone): a
 * page the app keeps out of sight while it shows the photo being read.
 */
export default function ReaderInApp() {
  const sent = useFromApp<{ photo: string }>();
  const done = useRef('');
  useEffect(() => {
    if (!sent?.photo || done.current === sent.photo) return;
    const photo = sent.photo;
    done.current = photo;
    void (async () => {
      const [blob, ai] = await Promise.all([fetch(photo).then((r) => r.blob()), getToken() ? scanAvailable() : false]);
      const read = await readCardPhoto(blob, { ai, onProgress: (p) => toApp({ type: 'reading', phase: p.phase, progress: p.progress }) });
      toApp({ type: 'read', result: read ?? { ok: false, error: 'read' } });
    })().catch(() => toApp({ type: 'read', result: { ok: false, error: 'read' } }));
  }, [sent]);
  return null;
}
