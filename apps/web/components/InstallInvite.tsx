'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { VMark } from '@/components/brand/VMark';
import { installWay, onInstallChange, promptInstall } from '@/lib/pwa';

const DISMISSED = 'vx_install_dismissed';

/**
 * On a phone, an invitation to put the app on the home screen: one tap where
 * the browser can do it (Android), the two taps to make where only the person
 * can (iPhone). Shown when it is of use (a card just went live), said no to
 * once and it stays away; nothing at all where it cannot be installed, or
 * already is.
 */
export function InstallInvite({ className = '' }: { className?: string }) {
  const { t } = useTranslation('notifications');
  const [way, setWay] = useState<'prompt' | 'ios' | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISMISSED)) return;
    } catch {
      return;
    }
    const look = () => setWay(installWay());
    look();
    return onInstallChange(look);
  }, []);

  const dismiss = () => {
    setWay(null);
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {
      // it simply comes back next time
    }
  };

  if (!way && !done) return null;
  return (
    <section aria-label={t('install.title')} className={`rounded-2xl bg-surface p-4 ring-1 ring-inset ring-line ${className}`} data-testid="install-invite">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-[#2563eb] text-white shadow-sm" aria-hidden>
          <VMark size={20} strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-ink">{t(done ? 'install.doneTitle' : 'install.title')}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">{t(done ? 'install.doneBody' : 'install.body')}</p>
        </div>
        {!done && (
          <button type="button" onClick={dismiss} aria-label={t('push.promptNo')} className="-me-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted">
            <Icon name="x" size={16} />
          </button>
        )}
      </div>
      {way === 'prompt' && !done && (
        <button
          type="button"
          className="v-btn mt-3 !h-11 w-full text-sm"
          onClick={async () => {
            // Refused in the browser's own window: that was the answer.
            if (await promptInstall()) setDone(true);
            else dismiss();
          }}
        >
          <Icon name="download" size={15} /> {t('install.button')}
        </button>
      )}
      {way === 'ios' && !done && (
        <ol className="mt-3 space-y-2 border-t border-line pt-3 text-sm text-ink">
          {(['share', 'plus'] as const).map((icon, i) => (
            <li key={icon} className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-accent ring-1 ring-inset ring-line">
                <Icon name={icon} size={16} />
              </span>
              {t(`install.ios.${i + 1}`)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
