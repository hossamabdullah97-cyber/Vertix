'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { triedCard, type TriedCard } from '@/lib/try-card';
import { useStoredTheme } from '@/lib/useStoredTheme';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { Brand } from '@/components/landing/shared';
import { Glow, Stage } from '@/components/ui/Stage';
import { HeroVisual } from '@/components/landing/HeroVisual';

/**
 * The frame every sign-in page shares: the form on a quiet sheet, and beside
 * it on wide screens the same card the landing page shows, so arriving here
 * does not feel like leaving the product.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  const { t } = useTranslation('auth');
  const theme = useStoredTheme();
  // The card they tried on the home page goes on here.
  const [tried, setTried] = useState<TriedCard | undefined>();
  useEffect(() => setTried(triedCard() ?? undefined), []);

  return (
    <div data-theme={theme} className="v-calm min-h-screen bg-canvas text-ink antialiased">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="relative flex min-h-screen flex-col lg:justify-center lg:py-[72px]">
          {/* On a phone the top is the brand's blue, as the app opens, and the form stands on a sheet over its foot. */}
          <div className="relative isolate px-5 max-lg:pb-20 max-lg:text-white sm:px-8 lg:static">
            <span className="absolute inset-0 -z-10 lg:hidden">
              <Glow color="#1557E6" />
            </span>
            <header className="flex h-[72px] shrink-0 items-center justify-between gap-3 max-lg:[&_*]:!text-white max-lg:[&_a>span:first-child]:!bg-transparent max-lg:[&_button]:!border-transparent max-lg:[&_button]:!bg-white/[0.16] lg:absolute lg:inset-x-8 lg:top-0">
              <Brand />
              <LanguageSwitcher />
            </header>
            <div className="mx-auto w-full max-w-[440px] pt-6 lg:px-1 lg:pb-6 lg:pt-0">
              <h1 className="text-4xl font-bold leading-tight">{title}</h1>
              {subtitle && <p className="mt-1.5 text-md leading-relaxed max-lg:text-white/90 lg:text-muted">{subtitle}</p>}
            </div>
          </div>
          <main className="flex flex-1 items-start justify-center px-4 pb-10 max-lg:-mt-14 sm:px-8 lg:flex-none lg:pb-0">
            <div className="v-card relative w-full max-w-[440px] !rounded-[28px] p-5 sm:p-8">{children}</div>
          </main>
          <footer className="flex h-14 shrink-0 items-center px-5 text-sm text-muted sm:px-8 lg:absolute lg:inset-x-0 lg:bottom-0">© {new Date().getFullYear()} Vertex Connect</footer>
        </div>

        <aside className="hidden p-4 ps-0 lg:block">
          <Stage className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col items-center justify-center !rounded-[36px] px-10">
            <div className="w-full max-w-[540px] [@media(max-height:820px)]:scale-[0.86]">
              <HeroVisual card={tried} />
            </div>
            <p className="mt-2 max-w-sm text-center text-lg leading-relaxed text-white/90">{t('showcase')}</p>
          </Stage>
        </aside>
      </div>
    </div>
  );
}
