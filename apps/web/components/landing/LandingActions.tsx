'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { SALES_MAILTO } from '@/lib/contact';
import { useSignedIn } from './Header';
import { REGISTER } from './shared';

/**
 * The closing section's buttons, which change once we know the visitor is
 * signed in; the rest of it renders on the server and ships no script.
 */
export function ClosingActions() {
  const { t } = useTranslation('landing');
  const signedIn = useSignedIn();
  return (
    <div className="relative flex flex-wrap gap-3">
      <Link href={signedIn ? '/dashboard' : REGISTER} className="v-btn !h-11 px-5 text-base">
        {signedIn ? t('nav.dashboard') : t('cta.primary')}
      </Link>
      <a href={SALES_MAILTO} className="v-btn v-btn-ghost !h-11 px-5 text-base">
        {t('cta.secondary')}
      </a>
    </div>
  );
}
