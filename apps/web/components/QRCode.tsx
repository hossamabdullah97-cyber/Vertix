'use client';

import { useMemo, useState } from 'react';
import { QR_BLACK, qrArt, qrColor, qrMarkOf, qrSvg, type QrLook } from '@/lib/qr-art';

const PLAIN: QrLook = { dots: 'square', ink: 'black', mark: 'none' };

/** A QR code, black and plain, or in a card's own look with its logo or photo in the middle. */
export function QRCode({ value, size = 200, look = PLAIN, accent = QR_BLACK, logo, avatar }: { value: string; size?: number; look?: QrLook; accent?: string; logo?: string | null; avatar?: string | null }) {
  const mark = qrMarkOf(look, { logo, avatar });
  const { src, side } = useMemo(() => {
    const art = qrArt(value, look.dots, !!mark);
    return { src: `data:image/svg+xml,${encodeURIComponent(qrSvg(art, { color: qrColor(look.ink, accent), side: 640, edge: 1 }))}`, side: (art.gap - 1.2) / (art.size + 2) };
  }, [value, look.dots, look.ink, accent, mark]);
  const photo = look.mark === 'photo';
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={size} height={size} alt="QR code" style={{ borderRadius: 10 }} />
      {mark && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mark} alt="" className="absolute inset-0 m-auto bg-white" style={{ width: size * side, height: size * side, objectFit: photo ? 'cover' : 'contain', borderRadius: photo ? '50%' : size * side * 0.14 }} />
      )}
    </span>
  );
}

/**
 * The code of a card people can open, as its owner keeps it (its colour, its
 * logo): the same picture they save and print. Plain when that cannot be
 * reached, as at a stand with no signal.
 */
export function CardQR({ slug, url, size }: { slug: string; /** Where it leads, its source included. */ url: string; size: number }) {
  const [away, setAway] = useState(false);
  if (away) return <QRCode value={url} size={size} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img key={slug} src={`/c/${encodeURIComponent(slug)}/qr`} width={size} height={size} alt="QR code" onError={() => setAway(true)} />;
}
