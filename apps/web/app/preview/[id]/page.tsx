import type { Viewport } from 'next';
import CardPreview from './CardPreview';

/** The width a phone lays a card out at. */
const PHONE = 390;

/**
 * Shown in the app narrower than a phone (`?fit=`, how wide), the card is
 * still laid out as on one and drawn smaller by the page itself: shrunk by
 * the app instead, Android leaves most of it undrawn.
 */
export async function generateViewport({ searchParams }: { searchParams: Promise<{ fit?: string }> }): Promise<Viewport> {
  const wide = Number((await searchParams).fit);
  if (!(wide >= 80 && wide <= 1200)) return {};
  const scale = Math.round((wide / PHONE) * 10_000) / 10_000;
  return { width: PHONE, initialScale: scale, minimumScale: scale, maximumScale: scale, userScalable: false };
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return <CardPreview params={props.params} />;
}
