import type { Metadata } from 'next';
import { StartPage } from '@/components/cards/StartPage';
import { getT, serverLocale } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = getT(await serverLocale(), 'landing');
  return { title: `${t('cta.primary')} · Vertex Connect`, robots: { index: false } };
}

export default function Page() {
  return <StartPage />;
}
