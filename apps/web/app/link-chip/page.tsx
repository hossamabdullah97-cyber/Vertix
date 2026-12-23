import type { Metadata } from 'next';
import { CarriedLink } from '@/components/nfc/CarriedLink';

export const metadata: Metadata = { title: 'Link an NFC card · Vertex Connect', robots: { index: false }, referrer: 'no-referrer' };

/** Linking a chip on the browser it was carried to: Chrome on a phone, nobody signed in. */
export default async function LinkChipPage(props: { searchParams: Promise<{ k?: string; l?: string }> }) {
  const { k, l } = await props.searchParams;
  return <CarriedLink ticket={typeof k === 'string' ? k : ''} lang={l === 'ar' || l === 'en' ? l : null} />;
}
