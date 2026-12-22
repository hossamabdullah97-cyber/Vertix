import type { Metadata } from 'next';
import { getT, serverLocale } from '@/lib/i18n/server';
import { ResetForm } from '@/components/auth/ResetForm';

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${getT(await serverLocale(), 'auth')('reset.title')} · Vertex Connect` };
}

export default async function ResetPasswordPage(props: { searchParams: Promise<{ token?: string }> }) {
  const searchParams = await props.searchParams;
  return <ResetForm token={typeof searchParams.token === 'string' ? searchParams.token : ''} />;
}
