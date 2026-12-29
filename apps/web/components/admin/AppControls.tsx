'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_PARTS, appWords, type AppControlInput, type AppPart, type AppPlatform, type AppPlatformView } from '@vertex/shared';
import { PanelHeader } from '@/components/analytics/parts';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { Sheet } from '@/components/ui/Sheet';
import { Toggle } from '@/components/ui/Toggle';
import { Field, Notice } from './shared';

type Say = 'maintenance' | 'notice';

/** What the app does when it opens: closed for now, a notice, and where it is downloaded from. */
export function AppControls({ platform, rules, set }: { platform: AppPlatform; rules: AppPlatformView['rules']; set: (change: AppControlInput) => Promise<void> }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const [saying, setSaying] = useState<Say | null>(null);
  const [link, setLink] = useState(rules.link ?? '');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function run(key: string, change: AppControlInput) {
    setBusy(key);
    setError('');
    try {
      await set(change);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy('');
    }
  }

  const address = typeof window === 'undefined' ? '' : `${window.location.host}/get-app`;

  return (
    <section className="v-card" data-testid="app-controls">
      <PanelHeader title={t('apps.runTitle')} meta={t(`apps.names.${platform}`)} />
      <div className="px-5 pb-5">
        {error && (
          <Notice tone="danger" onDismiss={() => setError('')}>
            {error}
          </Notice>
        )}
        <ul className="divide-y divide-line">
          {(['maintenance', 'notice'] as const).map((k) => {
            const said = rules[k];
            return (
              <li key={k} className="flex min-h-[64px] items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-md font-medium text-ink">{t(`apps.${k}.title`)}</span>
                  <span className={`block break-words text-base ${said && k === 'maintenance' ? 'text-red-700 dark:text-red-300' : 'text-muted'}`}>{said ? t(`apps.${k}.on`, { words: appWords(said, locale), interpolation: { escapeValue: false } }) : t(`apps.${k}.off`)}</span>
                </span>
                {said ? (
                  <button type="button" disabled={busy === k} onClick={() => void run(k, { [k]: null })} className="v-btn v-btn-ghost shrink-0">
                    {t(`apps.${k}.stop`)}
                  </button>
                ) : (
                  <button type="button" onClick={() => setSaying(k)} className="v-btn v-btn-ghost shrink-0">
                    {t(`apps.${k}.go`)}
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <form
          className="mt-5"
          onSubmit={(e) => {
            e.preventDefault();
            void run('link', { link: link.trim() || null });
          }}
        >
          <h3 className="text-md font-semibold text-ink">{t('apps.link.title')}</h3>
          <p className="mt-0.5 text-base text-muted">
            {t('apps.link.hint', { address })} {!rules.link && t(platform === 'ios' ? 'apps.link.builtInIos' : 'apps.link.builtIn')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input dir="ltr" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" aria-label={t('apps.link.field')} className="v-field min-w-0 flex-1 basis-52 rtl:text-right" />
            <button type="submit" disabled={busy === 'link' || link.trim() === (rules.link ?? '')} className="v-btn disabled:opacity-50">
              {t('apps.link.save')}
            </button>
            {rules.link && (
              <button type="button" disabled={busy === 'link'} onClick={() => void run('link', { link: null }).then((ok) => ok && setLink(''))} className="v-btn v-btn-ghost">
                {t('apps.link.reset')}
              </button>
            )}
          </div>
        </form>
      </div>
      <Words key={saying ?? ''} say={saying} onClose={() => setSaying(null)} set={set} />
    </section>
  );
}

/** Parts of the app, each on or off for everyone who has it. */
export function AppParts({ platform, off, set }: { platform: AppPlatform; off: string[]; set: (change: AppControlInput) => Promise<void> }) {
  const { t } = useTranslation('admin');
  const [error, setError] = useState('');
  const flip = (part: AppPart) => {
    setError('');
    void set({ off: APP_PARTS.filter((x) => (x === part ? !off.includes(x) : off.includes(x))) }).catch((e: Error) => setError(e.message));
  };
  return (
    <section className="v-card" data-testid="app-parts">
      <PanelHeader title={t('apps.partsTitle')} meta={t(`apps.names.${platform}`)} />
      <div className="px-5 pb-4">
        <p className="mb-1 text-base text-muted">{t('apps.partsHint')}</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <ul className="grid md:grid-cols-2 md:gap-x-10">
          {APP_PARTS.map((part) => (
            <li key={part} className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line text-md text-ink">
              {t(`apps.parts.${part}`)}
              <Toggle on={!off.includes(part)} label={t(`apps.parts.${part}`)} onChange={() => flip(part)} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** What people are told, in both languages. */
function Words({ say, onClose, set }: { say: Say | null; onClose: () => void; set: (change: AppControlInput) => Promise<void> }) {
  const { t } = useTranslation('admin');
  const [w, setW] = useState({ en: '', ar: '', url: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = (lang: 'ar' | 'en') => (
    <Field label={t(`apps.${lang}`)} htmlFor={`app-words-${lang}`} hint={lang === 'en' ? t('apps.wordsHint') : undefined}>
      <textarea id={`app-words-${lang}`} dir={lang === 'ar' ? 'rtl' : 'ltr'} rows={3} maxLength={300} value={w[lang]} onChange={(e) => setW({ ...w, [lang]: e.target.value })} className="v-field w-full" />
    </Field>
  );
  return (
    <Sheet
      open={!!say}
      onClose={onClose}
      title={say ? t(`apps.${say}.sheet`) : ''}
      closeLabel={t('close')}
      footer={
        <button type="submit" form="app-words" disabled={busy || !(w.en.trim() || w.ar.trim())} className="v-btn w-full disabled:opacity-50">
          {busy ? t('apps.working') : say ? t(`apps.${say}.go`) : ''}
        </button>
      }
    >
      <form
        id="app-words"
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!say) return;
          setBusy(true);
          setError('');
          try {
            const words = { en: w.en.trim(), ar: w.ar.trim() };
            await set(say === 'notice' ? { notice: { ...words, url: w.url.trim() || null } } : { maintenance: words });
            onClose();
          } catch (x) {
            setError((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-md leading-relaxed text-muted">{say ? t(`apps.${say}.body`) : ''}</p>
        {error && <Notice tone="danger">{error}</Notice>}
        {field('ar')}
        {field('en')}
        {say === 'notice' && (
          <Field label={t('apps.notice.url')} htmlFor="app-words-url">
            <input id="app-words-url" dir="ltr" type="url" placeholder="https://" value={w.url} onChange={(e) => setW({ ...w, url: e.target.value })} className="v-field w-full rtl:text-right" />
          </Field>
        )}
      </form>
    </Sheet>
  );
}
