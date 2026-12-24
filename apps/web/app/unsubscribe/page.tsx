'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { API_URL } from '@/lib/api';
import { Brand } from '@/components/landing/shared';
import { Icon } from '@/components/Icon';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';

/**
 * Where "Stop these emails" in a tip or reminder lands: turns them off for
 * that person straight away, signed in or not, and says what still comes.
 */
export default function UnsubscribePage() {
  const { t } = useTranslation('notifications');
  const [state, setState] = useState<'working' | 'done' | 'bad'>('working');
  // From someone they met, rather than from us: that person's messages end, and there is no account of theirs to go to.
  const [followUp, setFollowUp] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const u = q.get('u');
    const tok = q.get('t');
    const f = q.get('f');
    if (f && tok) {
      setFollowUp(true);
      fetch(`${API_URL}/follow-ups/opt-out`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ f, t: tok }) })
        .then((r) => setState(r.ok ? 'done' : 'bad'))
        .catch(() => setState('bad'));
      return;
    }
    if (!u || !tok) {
      setState('bad');
      return;
    }
    fetch(`${API_URL}/engagement/unsubscribe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ u, t: tok }) })
      .then((r) => setState(r.ok ? 'done' : 'bad'))
      .catch(() => setState('bad'));
  }, []);

  return (
    <div className="v-calm flex min-h-screen flex-col bg-canvas text-ink antialiased">
      <header className="flex h-16 items-center justify-between bg-surface px-4 sm:px-6">
        <Brand />
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <div role="status" className="w-full max-w-[440px] rounded-[30px] bg-surface p-8 text-center">
          <span
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] ${state === 'bad' ? 'bg-amber-500/10 text-amber-600' : 'bg-emerald-500/10 text-emerald-600'}`}
            aria-hidden
          >
            <Icon name={state === 'bad' ? 'alert' : state === 'done' ? 'check' : 'loader'} size={20} />
          </span>
          <h1 className="mt-4 text-2xl font-semibold">{t(followUp ? 'unsubscribe.followUp.title' : 'unsubscribe.title')}</h1>
          <p className="mt-2 text-md leading-relaxed text-muted" data-testid="unsubscribe-result">
            {state === 'working' ? t('unsubscribe.working') : state === 'done' ? t(followUp ? 'unsubscribe.followUp.done' : 'unsubscribe.done') : t(followUp ? 'unsubscribe.followUp.bad' : 'unsubscribe.bad')}
          </p>
          {state === 'done' && !followUp && <p className="mt-2 text-sm text-muted">{t('unsubscribe.doneHint')}</p>}
          {!followUp && <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href="/notifications?settings=1" className="v-btn">
              {t('unsubscribe.settings')}
            </Link>
            <Link href="/dashboard" className="v-btn v-btn-ghost">
              {t('unsubscribe.home')}
            </Link>
          </div>}
        </div>
      </main>
    </div>
  );
}
