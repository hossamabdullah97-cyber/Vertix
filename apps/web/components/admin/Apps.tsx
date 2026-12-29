'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_PLATFORMS, type AppControlInput, type AppPlatform, type AppPlatformView, type AppsView } from '@vertex/shared';
import { authFetch } from '@/lib/client';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { BarList, PanelHeader } from '@/components/analytics/parts';
import { DayBars } from '@/components/charts/DayBars';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppControls, AppParts } from './AppControls';
import { AppDevices } from './AppDevices';
import { AppNews } from './AppNews';
import { Notice } from './shared';

/**
 * The phone app from behind: how many use it on each kind of phone, the
 * versions they run, what it is told when it opens, and the phones
 * themselves. The two apps are chosen from their own numbers at the top;
 * everything under them is about the one chosen.
 */
export function Apps({ onErrors }: { onErrors: () => void }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const [on, setOn] = useState<AppPlatform>('android');
  const [v, setV] = useState<AppsView | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => authFetch<AppsView>('/admin/apps').then(setV), []);
  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, [load]);

  /** Changes what the chosen app is told; throws, so whoever asked can say why not. */
  const set = useCallback(
    async (change: AppControlInput) => {
      await authFetch(`/admin/apps/${on}`, { method: 'PATCH', body: JSON.stringify(change) });
      await load();
    },
    [on, load],
  );

  const n = (x: number) => formatNumber(x, locale);
  const day = (d: string) => formatDate(`${d}T12:00:00Z`, locale, { day: 'numeric', month: 'long' });
  if (!v) return error ? <Notice tone="danger">{error}</Notice> : <div className="v-skeleton h-96 rounded-[20px]" />;

  const p = v[on];
  const name = t(`apps.names.${on}`);
  const everyone = v.where.app + v.where.web + v.where.both;
  const values = v.daily.map((d) => d[on]);

  return (
    <div className="space-y-5">
      <p className="max-w-[720px] text-md text-muted">{t('apps.intro')}</p>
      {error && (
        <Notice tone="danger" onDismiss={() => setError('')}>
          {error}
        </Notice>
      )}

      <div role="radiogroup" aria-label={t('apps.choose')} className="grid gap-3 md:grid-cols-2 md:gap-4">
        {APP_PLATFORMS.map((id) => (
          <AppCard key={id} id={id} p={v[id]} on={on === id} onPick={() => setOn(id)} />
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4" data-testid="app-tiles">
        {[
          { key: 'signedIn', value: p.signedIn },
          { key: 'newPeople', value: p.newPeople },
          { key: 'downloads', value: p.downloads },
          { key: 'errors', value: p.errors, go: p.errors ? onErrors : undefined },
        ].map((x) => (
          <div key={x.key} className="v-panel min-w-0">
            <dt className="text-base text-muted">{t(`apps.${x.key}`)}</dt>
            <dd className="tabular mt-1 text-3xl font-semibold text-ink">
              {x.go ? (
                <button type="button" onClick={x.go} className="text-accent hover:underline">
                  {n(x.value)}
                </button>
              ) : (
                n(x.value)
              )}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="v-card">
          <PanelHeader title={t('apps.activeTitle')} meta={name} />
          <div className="px-5 pb-5 pt-2">
            <DayBars values={values} labels={v.daily.map((d) => formatNumber(Number(d.day.slice(8)), locale))} names={v.daily.map((d) => day(d.day))} label={t('apps.activeLabel', { name })} />
          </div>
        </section>
        <section className="v-card">
          <PanelHeader title={t('apps.whereTitle')} meta={t('apps.whereMeta')} />
          <BarList
            max={Math.max(1, everyone)}
            rows={(['both', 'app', 'web'] as const).map((k) => ({
              key: k,
              label: t(`apps.where.${k}`),
              value: v.where[k],
              aside: everyone ? formatNumber(v.where[k] / everyone, locale, { style: 'percent', maximumFractionDigits: 0 }) : undefined,
            }))}
          />
        </section>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <AppControls key={on} platform={on} rules={p.rules} set={set} />
        <div className="space-y-5">
          <Versions p={p} set={set} />
          <AppNews platform={on} reach={{ android: v.android.reach, ios: v.ios.reach }} />
        </div>
      </div>

      <AppParts platform={on} off={p.rules.off} set={set} />

      <AppDevices key={`phones-${on}`} platform={on} onChanged={() => void load().catch(() => undefined)} />
    </div>
  );
}

/** One app in numbers, and the choice of it. */
function AppCard({ id, p, on, onPick }: { id: AppPlatform; p: AppPlatformView; on: boolean; onPick: () => void }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const n = (x: number) => formatNumber(x, locale);
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} data-testid={`app-${id}`} className={`v-panel min-w-0 text-start ${on ? 'ring-2 ring-inset ring-accent' : 'hover:bg-elevated/60'}`}>
      <span className="flex items-center gap-2.5">
        <PlatformMark id={id} />
        <span className="text-lg font-semibold text-ink">{t(`apps.names.${id}`)}</span>
        <span className="ms-auto text-base text-muted">{t('apps.devicesNow')}</span>
        <span className="tabular text-3xl font-semibold text-ink">{n(p.devices)}</span>
      </span>
      {p.devices + p.people === 0 ? (
        <span className="mt-4 block text-md leading-relaxed text-muted">{t(id === 'ios' ? 'apps.noneIos' : 'apps.none')}</span>
      ) : (
        <span className="mt-4 grid grid-cols-4 gap-2">
          {([['people', p.people], ['today', p.today], ['week', p.week], ['month', p.month]] as const).map(([k, x]) => (
            <span key={k} className="min-w-0">
              <span className="tabular block text-xl font-semibold text-ink">{n(x)}</span>
              <span className="block text-sm leading-snug text-muted">{t(`apps.${k}`)}</span>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function PlatformMark({ id }: { id: AppPlatform }) {
  return (
    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-accent/10 text-accent">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {id === 'android' ? <path d="M4 17a8 8 0 0 1 16 0zM7 5.5 8.8 9M17 5.5 15.2 9M9 13.5h.01M15 13.5h.01" /> : <path d="M8 2.5h8a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5H8A2.5 2.5 0 0 1 5.5 19V5A2.5 2.5 0 0 1 8 2.5zM10.5 5.5h3" />}
      </svg>
    </span>
  );
}

/** The versions phones run, and the oldest that may go on without updating. */
function Versions({ p, set }: { p: AppPlatformView; set: (change: AppControlInput) => Promise<void> }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const least = p.rules.minUpdateAt;
  const when = (d: string) => formatDateTime(d, locale);
  const known = p.versions.filter((x) => x.updateAt);

  async function stop() {
    setBusy(true);
    setError('');
    try {
      await set({ minUpdateAt: null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="v-card" data-testid="app-versions">
      <PanelHeader title={t('apps.versionsTitle')} />
      <div className="px-5 pb-5">
        {error && <Notice tone="danger">{error}</Notice>}
        {p.versions.length === 0 ? (
          <p className="py-4 text-md text-muted">{t('apps.versionsEmpty')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {p.versions.slice(0, 12).map((x) => (
              <li key={`${x.version}${x.updateAt}`} className="flex min-h-[56px] flex-wrap items-center gap-x-3 gap-y-1 py-2 text-md">
                <span className="min-w-0 flex-1 basis-44 text-ink">
                  {x.updateAt ? t('apps.versionFrom', { when: when(x.updateAt) }) : t('apps.versionUnknown')}
                  {x.updateAt && x.updateAt === known[0]?.updateAt && <span className="v-badge v-badge-success ms-2">{t('apps.newest')}</span>}
                  {x.updateAt && x.updateAt === least && <span className="v-badge v-badge-warning ms-2">{t('apps.oldest')}</span>}
                </span>
                <span className="tabular font-semibold text-ink">{formatNumber(x.devices, locale)}</span>
                {x.updateAt && x.updateAt !== least && p.versions.length > 1 && (
                  <button type="button" onClick={() => setAsking(x.updateAt)} className="v-btn v-btn-ghost !h-10 text-base">
                    {t('apps.require')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {least && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] bg-elevated px-4 py-3">
            <p className="min-w-0 flex-1 text-md text-ink">
              {t('apps.oldest')}: {when(least)}
            </p>
            <button type="button" onClick={() => void stop()} disabled={busy} className="v-btn v-btn-ghost !h-10 text-base">
              {t('apps.stopRequire')}
            </button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!asking}
        title={t('apps.requireTitle')}
        body={t('apps.requireBody', { when: asking ? when(asking) : '' })}
        confirmLabel={t('apps.requireConfirm')}
        busyLabel={t('apps.working')}
        cancelLabel={t('apps.cancel')}
        onConfirm={async () => {
          await set({ minUpdateAt: asking });
          setAsking(null);
        }}
        onCancel={() => setAsking(null)}
      />
    </section>
  );
}
