'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { DirectionalIcon } from '@/components/i18n/DirectionalIcon';
import { LOOKS, keepTriedCard, triedCard } from '@/lib/try-card';
import { useSignedIn } from './Header';
import { HeroVisual } from './HeroVisual';
import { REGISTER } from './shared';

/**
 * A card to try before signing up: the visitor's own name on the real card,
 * as it is typed. What they made is kept in their browser, and sign-up
 * carries on with it. Two cells of the hero's grid: the card, and under it
 * (beside it on a wide screen) the two fields, so on a phone both stay in
 * sight above the keyboard.
 */
export function TryCard() {
  const { t } = useTranslation('landing');
  const router = useRouter();
  const signedIn = useSignedIn();
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [look, setLook] = useState(LOOKS[0].key);
  const [touched, setTouched] = useState(false);

  // Back on the page (a look at the prices, a reload): what they had made.
  useEffect(() => {
    const had = triedCard();
    if (!had) return;
    setName(had.name);
    setTitle(had.title);
    setLook(had.look);
  }, []);
  useEffect(() => {
    if (touched) keepTriedCard({ name, title, look });
  }, [touched, name, title, look]);

  const mine = !!(name.trim() || title.trim());
  // The card redraws after the typing, never in its way.
  const shown = useDeferredValue(useMemo(() => ({ name: name.trim(), title: title.trim(), look }), [name, title, look]));
  const edit = (set: (v: string) => void) => (v: string) => {
    setTouched(true);
    set(v);
  };

  return (
    <>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <HeroVisual card={shown} />
      </div>
      <div className="max-w-xl max-lg:mx-auto max-lg:w-full lg:self-start">
        {signedIn ? (
          <Link href="/dashboard" className="v-btn !h-12 px-5 text-base max-sm:w-full">
            {t('nav.dashboard')} <DirectionalIcon name="arrow" size={15} />
          </Link>
        ) : (
          <form
            data-testid="try-card"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(REGISTER);
            }}
          >
            <p className="text-sm font-medium text-ink">{t('try.title')}</p>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <input className="v-field !h-12 min-w-0" value={name} onChange={(e) => edit(setName)(e.target.value)} placeholder={t('try.name')} aria-label={t('try.name')} autoComplete="name" maxLength={60} />
              <input className="v-field !h-12 min-w-0" value={title} onChange={(e) => edit(setTitle)(e.target.value)} placeholder={t('try.job')} aria-label={t('try.job')} autoComplete="organization-title" maxLength={60} />
            </div>
            <div role="radiogroup" aria-label={t('try.colour')} className="-ms-1.5 mt-1.5 flex">
              {LOOKS.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  role="radio"
                  aria-checked={look === l.key}
                  aria-label={t(`try.looks.${l.key}`)}
                  onClick={() => edit(setLook)(l.key)}
                  className="flex h-11 w-11 items-center justify-center"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-canvas ${look === l.key ? 'ring-2 ring-accent' : 'ring-1 ring-line-strong'}`}
                    style={{ background: l.mode === 'dark' ? '#141416' : l.accent }}
                  >
                    {l.mode === 'dark' && <span className="h-3 w-3 rounded-full" style={{ background: l.accent }} />}
                  </span>
                </button>
              ))}
            </div>
            <button type="submit" className="v-btn mt-2 !h-12 px-6 text-base max-sm:w-full" data-testid="try-keep">
              {t(mine ? 'try.keep' : 'hero.primary')} <DirectionalIcon name="arrow" size={15} />
            </button>
          </form>
        )}
        {/* The plain facts, as one quiet line rather than a row of ticks. */}
        <p className="mt-3 text-sm leading-relaxed text-muted max-sm:text-center">{(['free', 'phones'] as const).map((k) => t(`hero.facts.${k}`)).join(' · ')}</p>
        {/* The header has no room for it on a phone. */}
        {!signedIn && (
          <p className="flex min-h-11 items-center justify-center gap-1.5 text-sm text-muted sm:hidden">
            {t('hero.have')}
            <Link href="/login" className="v-hit font-medium text-accent">
              {t('nav.signIn')}
            </Link>
          </p>
        )}
      </div>
    </>
  );
}
