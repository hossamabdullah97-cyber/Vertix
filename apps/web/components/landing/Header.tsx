'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { isAuthenticated } from '@/lib/client';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { LOCALE_LABELS } from '@/lib/i18n/config';
import { Brand, REGISTER, WRAP } from './shared';

const LINKS = [
  { href: '#trades', key: 'trades' },
  { href: '#how', key: 'how' },
  { href: '#product', key: 'product' },
  { href: '#pricing', key: 'pricing' },
  { href: '#faq', key: 'faq' },
] as const;

/** Signed-in visitors get a way back to their workspace instead of sign-up. */
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(isAuthenticated()), []);
  return signedIn;
}

/** The other language, as a quiet text button: its own name, or on a phone its short form. */
function Language() {
  const { locale, toggleLocale } = useLocale();
  const { t } = useTranslation('common');
  const other = locale === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={t('toggleLanguage')}
      title={t('toggleLanguage')}
      className="flex h-11 min-w-11 items-center justify-center rounded-[13px] px-2.5 text-base text-muted transition-colors hover:bg-elevated hover:text-ink"
    >
      <span className="sm:hidden">{other === 'ar' ? 'عربي' : 'EN'}</span>
      <span className="max-sm:hidden">{LOCALE_LABELS[other]}</span>
    </button>
  );
}

/** A label that shortens on a phone, so the header always fits its width. */
function Fit({ short, long }: { short: string; long: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{long}</span>
    </>
  );
}

export function Header() {
  const { t } = useTranslation('landing');
  const signedIn = useSignedIn();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`sticky top-0 z-40 border-b bg-canvas/95 backdrop-blur-md transition-colors ${scrolled ? 'border-line' : 'border-transparent'}`}>
      <div className={`${WRAP} flex h-16 items-center gap-2 lg:gap-6`}>
        <Brand />
        <nav aria-label={t('nav.label')} className="hidden items-center gap-0.5 lg:flex">
          {LINKS.map((l) => (
            <a key={l.key} href={l.href} className="rounded-[12px] px-3 py-2 text-base text-muted transition-colors hover:text-ink">
              {t(`nav.${l.key}`)}
            </a>
          ))}
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <Language />
          {signedIn ? (
            <Link href="/dashboard" className="v-btn !h-11 px-4 text-base">
              <Fit short={t('nav.dashboardShort')} long={t('nav.dashboard')} />
            </Link>
          ) : (
            <>
              <Link href="/login" className="flex h-11 items-center rounded-full px-3 text-base font-medium text-muted transition-colors hover:text-ink max-sm:hidden">
                {t('nav.signIn')}
              </Link>
              <Link href={REGISTER} className="v-btn !h-11 px-4 text-base">
                <Fit short={t('nav.startShort')} long={t('nav.start')} />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
