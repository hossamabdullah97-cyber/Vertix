'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { triedCard, type TriedCard } from '@/lib/try-card';
import type { FirstCard } from '@/lib/first-card';
import { useMediaQuery } from '@/lib/useIsPhone';
import { useStoredTheme } from '@/lib/useStoredTheme';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { Brand } from '@/components/landing/shared';
import { HeroVisual } from '@/components/landing/HeroVisual';

/** Drawn as visitors see it, so only loaded when there is one. */
const KeptCard = dynamic(() => import('./KeptCard'), { ssr: false });

/**
 * The frame every sign-in page shares: the form on a quiet sheet, and beside
 * it on wide screens the same card the landing page shows, so arriving here
 * does not feel like leaving the product.
 */
export function AuthShell({ title, subtitle, card = null, children }: { title: string; subtitle?: React.ReactNode; /** The card this sign-up saves. */ card?: FirstCard | null; children: React.ReactNode }) {
  const wide = useMediaQuery('(min-width: 1024px)', false);
  const { t } = useTranslation('auth');
  const theme = useStoredTheme();
  // The card they tried on the home page goes on here.
  const [tried, setTried] = useState<TriedCard | undefined>();
  useEffect(() => setTried(triedCard() ?? undefined), []);

  return (
    <div data-theme={theme} className="v-calm min-h-screen bg-canvas text-ink antialiased">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="flex min-h-screen flex-col bg-surface px-4 sm:px-8">
          <header className="flex h-16 shrink-0 items-center justify-between gap-3">
            <Brand />
            <LanguageSwitcher />
          </header>
          {/* On a phone a short form (an invite, a new password) starts under the
              header instead of floating mid-screen; wider screens centre it. */}
          <main className="flex flex-1 items-start justify-center pb-10 pt-8 sm:items-center sm:py-10">
            <div className="w-full max-w-[380px]">
              <h1 className="text-4xl font-semibold leading-tight tracking-[-0.02em] text-ink rtl:tracking-normal">{title}</h1>
              {subtitle && <p className="mt-2 text-md leading-relaxed text-muted">{subtitle}</p>}
              <div className="mt-8">{children}</div>
            </div>
          </main>
          <footer className="flex h-14 shrink-0 items-center text-sm text-muted">© {new Date().getFullYear()} Vertex Connect</footer>
        </div>

        <aside className="relative hidden flex-col items-center justify-center overflow-hidden border-s border-line px-10 py-12 lg:flex">
          {card ? (
            wide && <KeptCard card={card} />
          ) : (
            <>
              <div className="w-full max-w-[540px] [@media(max-height:820px)]:scale-[0.86]">
                <HeroVisual card={tried} />
              </div>
              <p className="mt-2 max-w-sm text-center text-md leading-relaxed text-muted">{t('showcase')}</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
