import type { Metadata } from 'next';
import { getT, serverLocale } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${getT(await serverLocale(), 'auth')('forgot.title')} · Vertex Connect` };
}

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
