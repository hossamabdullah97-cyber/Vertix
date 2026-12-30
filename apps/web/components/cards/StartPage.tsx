'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { isAuthenticated } from '@/lib/client';
import { useStoredTheme } from '@/lib/useStoredTheme';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { Brand } from '@/components/landing/shared';
import { QuickStartBefore } from './QuickStart';

/** A first card with no account yet: the same steps as inside, in a plain frame. Someone signed in makes theirs inside. */
export function StartPage() {
  const { t } = useTranslation('auth');
  const theme = useStoredTheme();
  const router = useRouter();
  useEffect(() => {
    if (isAuthenticated()) router.replace('/cards?new=1');
  }, [router]);
  return (
    <div data-theme={theme} className="v-calm min-h-screen bg-canvas text-ink antialiased">
      {/* On a phone the steps have a bar of their own. */}
      <header className="hidden h-[72px] items-center gap-4 border-b border-line bg-surface px-7 lg:flex">
        <Brand />
        <span className="flex-1" />
        <LanguageSwitcher />
        <p className="flex items-center gap-1.5 text-base text-muted">
          {t('register.switchPrompt')}
          <Link href="/login" className="v-hit font-medium text-accent hover:underline">
            {t('register.switchAction')}
          </Link>
        </p>
      </header>
      <main>
        <QuickStartBefore />
      </main>
    </div>
  );
}
