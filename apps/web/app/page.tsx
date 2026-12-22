import type { Metadata } from 'next';
import { Landing } from '@/components/landing/Landing';
import { apiGet } from '@/lib/api';
import { getT, serverLocale } from '@/lib/i18n/server';

/** In the visitor's language: the browser tab, and what a search result or a shared link says. */
export async function generateMetadata(): Promise<Metadata> {
  const t = getT(await serverLocale(), 'landing');
  return { title: `Vertex Connect · ${t('hero.eyebrow')}`, description: t('hero.subtitle') };
}

/** Prices are settings on the API; a minute-old copy is fine for the home page. */
export const revalidate = 60;

export default async function Home() {
  const plans = await apiGet<{ prices: Partial<Record<'PERSONAL' | 'PRO' | 'BUSINESS', number | null>> }>('/billing/plans');
  return <Landing prices={plans?.prices ?? {}} />;
}
