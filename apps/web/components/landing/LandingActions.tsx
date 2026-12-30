'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { SALES_MAILTO } from '@/lib/contact';
import { useSignedIn } from './Header';
import { START } from './shared';

/**
 * The closing section's buttons, which change once we know the visitor is
 * signed in; the rest of it renders on the server and ships no script.
 */
export function ClosingActions() {
  const { t } = useTranslation('landing');
  const signedIn = useSignedIn();
  return (
    <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row">
      <Link href={signedIn ? '/dashboard' : START} className="flex h-[52px] items-center justify-center rounded-[15px] bg-white px-7 text-lg font-semibold text-[#14171c] transition-colors hover:bg-white/90">
        {signedIn ? t('nav.dashboard') : t('cta.primary')}
      </Link>
      <a href={SALES_MAILTO} className="flex h-[52px] items-center justify-center rounded-[15px] bg-white/15 px-7 text-lg font-semibold text-white transition-colors hover:bg-white/25">
        {t('cta.secondary')}
      </a>
    </div>
  );
}
