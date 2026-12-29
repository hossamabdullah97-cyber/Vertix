'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_NEWS_PAGES, APP_PLATFORMS, type AppNewsInput, type AppNewsPage, type AppPlatform } from '@vertex/shared';
import { authFetch } from '@/lib/client';
import { formatNumber } from '@/lib/format';
import { PanelHeader } from '@/components/analytics/parts';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { Segments } from '@/components/ui/Page';
import { Sheet } from '@/components/ui/Sheet';
import { Field, Notice } from './shared';

const PAGES = Object.keys(APP_NEWS_PAGES) as AppNewsPage[];
const BLANK = { titleAr: '', titleEn: '', bodyAr: '', bodyEn: '', page: '' as AppNewsPage | '' };

/** Telling everyone with the app something, on one kind of phone or both. */
export function AppNews({ platform, reach }: { platform: AppPlatform; reach: Record<AppPlatform, number> }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const n = (x: number) => formatNumber(x, locale);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<AppPlatform | 'both'>(platform);
  const [w, setW] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ people: number; phones: number } | null>(null);
  const ready = !!(w.titleAr.trim() || w.titleEn.trim());

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const news: AppNewsInput = { to: to === 'both' ? [...APP_PLATFORMS] : [to], title: { ar: w.titleAr.trim(), en: w.titleEn.trim() }, body: { ar: w.bodyAr.trim(), en: w.bodyEn.trim() }, page: w.page || null };
      setSent(await authFetch('/admin/apps/news', { method: 'POST', body: JSON.stringify(news) }));
      setOpen(false);
      setW(BLANK);
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="v-card" data-testid="app-news">
      <PanelHeader title={t('apps.news.title')} />
      <div className="px-5 pb-5">
        {sent && (
          <Notice tone="success" onDismiss={() => setSent(null)}>
            {t('apps.news.sent', { people: n(sent.people), phones: n(sent.phones) })}
          </Notice>
        )}
        <p className="text-md leading-relaxed text-muted">{t('apps.news.body')}</p>
        <p className="mt-2 text-md text-ink">{reach[platform] ? t('apps.news.reach', { n: n(reach[platform]) }) : t(platform === 'ios' ? 'apps.news.noneIos' : 'apps.news.noneAndroid')}</p>
        <button
          type="button"
          onClick={() => {
            setTo(platform);
            setSent(null);
            setOpen(true);
          }}
          className="v-btn mt-4"
        >
          {t('apps.news.write')}
        </button>
      </div>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('apps.news.title')}
        closeLabel={t('close')}
        footer={
          <button type="submit" form="app-news" disabled={busy || !ready} className="v-btn w-full disabled:opacity-50">
            {t(busy ? 'apps.news.sending' : 'apps.news.go')}
          </button>
        }
      >
        <form id="app-news" className="space-y-4" onSubmit={(e) => void send(e)}>
          {error && <Notice tone="danger">{error}</Notice>}
          <Segments
            label={t('apps.news.to')}
            full
            value={to}
            onChange={setTo}
            options={[
              { id: 'android' as const, label: t('apps.names.android') },
              { id: 'ios' as const, label: t('apps.names.ios') },
              { id: 'both' as const, label: t('apps.news.both') },
            ]}
          />
          {(['Ar', 'En'] as const).map((l) => (
            <fieldset key={l} className="space-y-2.5">
              <legend className="mb-1.5 text-base font-medium text-ink">{t(l === 'Ar' ? 'apps.ar' : 'apps.en')}</legend>
              <input dir={l === 'Ar' ? 'rtl' : 'ltr'} maxLength={80} value={w[`title${l}`]} onChange={(e) => setW({ ...w, [`title${l}`]: e.target.value })} placeholder={t('apps.news.headline')} aria-label={`${t('apps.news.headline')} (${t(l === 'Ar' ? 'apps.ar' : 'apps.en')})`} className="v-field w-full" />
              <textarea dir={l === 'Ar' ? 'rtl' : 'ltr'} rows={3} maxLength={300} value={w[`body${l}`]} onChange={(e) => setW({ ...w, [`body${l}`]: e.target.value })} placeholder={t('apps.news.text')} aria-label={`${t('apps.news.text')} (${t(l === 'Ar' ? 'apps.ar' : 'apps.en')})`} className="v-field w-full" />
            </fieldset>
          ))}
          <p className="text-sm text-muted">{t('apps.wordsHint')}</p>
          <Field label={t('apps.news.page')} htmlFor="app-news-page">
            <select id="app-news-page" value={w.page} onChange={(e) => setW({ ...w, page: e.target.value as AppNewsPage | '' })} className="v-field w-full">
              <option value="">{t('apps.news.pages.none')}</option>
              {PAGES.map((p) => (
                <option key={p} value={p}>
                  {t(`apps.news.pages.${p}`)}
                </option>
              ))}
            </select>
          </Field>
        </form>
      </Sheet>
    </section>
  );
}
