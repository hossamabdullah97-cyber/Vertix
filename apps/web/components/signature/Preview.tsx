'use client';

import { useState } from 'react';
import { SAMPLE } from '@/lib/signature';

/**
 * The signature under a short message, on white as mail shows it. In a frame
 * of its own, so the app's styles don't flatter it; no script runs in it.
 * As tall as what it holds: the frame's own height would never let it shrink.
 */
export function SignaturePreview({ html, lang, title }: { html: string; lang: 'ar' | 'en'; title: string }) {
  const [height, setHeight] = useState(300);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const lines = SAMPLE[lang].map((l) => `<p style="margin:0 0 10px">${l}</p>`).join('');
  const doc = `<!doctype html><html dir="${dir}" lang="${lang}"><meta charset="utf-8"><base target="_blank"><body style="margin:0;padding:22px 22px 24px;background:#fff;color:#3b414a;font:15px/1.6 'Segoe UI',Arial,sans-serif;overflow-x:auto;overflow-y:hidden">${lines}<div style="height:12px"></div><div id="signature">${html}</div></body></html>`;
  return (
    <iframe
      title={title}
      srcDoc={doc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={(e) => setHeight(e.currentTarget.contentDocument?.body.offsetHeight ?? 300)}
      className="block w-full bg-white"
      style={{ height, colorScheme: 'light' }}
      data-testid="signature-preview"
    />
  );
}
