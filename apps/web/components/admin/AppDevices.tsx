'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppDeviceView, AppPlatform } from '@vertex/shared';
import { authFetch } from '@/lib/client';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { Avatar } from '@/components/Avatar';
import { PanelHeader } from '@/components/analytics/parts';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Notice, SearchField } from './shared';

type Page = { rows: AppDeviceView[]; more: boolean };

/** Every phone with the app, the one opened last first; a lost one can be signed out. */
export function AppDevices({ platform, onChanged }: { platform: AppPlatform; onChanged: () => void }) {
  const { t } = useTranslation('admin');
  const { locale } = useLocale();
  const [q, setQ] = useState('');
  const [list, setList] = useState<Page | null>(null);
  const [page, setPage] = useState(0);
  const [out, setOut] = useState<AppDeviceView | null>(null);
  const [error, setError] = useState('');
  const asked = useRef(0);

  const load = useCallback(
    async (at: number) => {
      const mine = ++asked.current;
      try {
        const got = await authFetch<Page>(`/admin/apps/devices?${new URLSearchParams({ platform, page: String(at), ...(q.trim() ? { search: q.trim() } : {}) })}`);
        if (mine !== asked.current) return;
        setList((was) => (at && was ? { rows: [...was.rows, ...got.rows], more: got.more } : got));
        setPage(at);
      } catch (e) {
        if (mine === asked.current) setError((e as Error).message);
      }
    },
    [platform, q],
  );
  useEffect(() => {
    const timer = setTimeout(() => void load(0), q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const who = (d: AppDeviceView) => d.user?.name || d.user?.email || t('apps.nobody');
  const phone = (d: AppDeviceView) => [d.model, d.os && `${platform === 'ios' ? 'iOS' : 'Android'} ${d.os}`].filter(Boolean).join(' · ');

  return (
    <section className="v-card overflow-hidden" data-testid="app-devices">
      <PanelHeader title={t('apps.devicesTitle')} action={<SearchField value={q} onChange={setQ} placeholder={t('apps.search')} className="w-48 sm:w-72" />} />
      {error && (
        <div className="px-5">
          <Notice tone="danger" onDismiss={() => setError('')}>
            {error}
          </Notice>
        </div>
      )}
      {!list ? (
        <div className="v-skeleton m-5 h-40 rounded-[16px]" />
      ) : list.rows.length === 0 ? (
        <p className="px-6 py-10 text-center text-md text-muted">{t('apps.devicesEmpty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="v-table">
            <thead>
              <tr>
                <th>{t('apps.cols.person')}</th>
                <th className="hidden md:table-cell">{t('apps.cols.phone')}</th>
                <th className="hidden lg:table-cell">{t('apps.cols.version')}</th>
                <th className="hidden sm:table-cell">{t('apps.cols.last')}</th>
                <th aria-label={t('apps.signOut')} />
              </tr>
            </thead>
            <tbody>
              {list.rows.map((d) => (
                <tr key={d.id}>
                  <td className="w-full max-w-0">
                    <span className="flex items-center gap-3">
                      <Avatar user={{ name: d.user?.name, email: d.user?.email ?? '?' }} size={38} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{who(d)}</span>
                        {d.user?.name && (
                          <span dir="ltr" className="block truncate text-sm text-muted rtl:text-right">
                            {d.user.email}
                          </span>
                        )}
                        <span className="block truncate text-sm text-muted md:hidden">
                          <bdi>{phone(d) || t('apps.unknownPhone')}</bdi>
                          <span className="sm:hidden"> · {formatRelativeTime(d.lastSeenAt, locale, 'short')}</span>
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap text-md md:table-cell">{phone(d) ? <bdi>{phone(d)}</bdi> : <span className="text-muted">{t('apps.unknownPhone')}</span>}</td>
                  <td className="hidden whitespace-nowrap text-md text-muted lg:table-cell">{d.updateAt ? formatDateTime(d.updateAt, locale) : '—'}</td>
                  <td className="hidden whitespace-nowrap text-md text-muted sm:table-cell" title={formatDateTime(d.lastSeenAt, locale)}>
                    {formatRelativeTime(d.lastSeenAt, locale)}
                  </td>
                  <td className="whitespace-nowrap !text-end">
                    {d.sessionId ? (
                      <button type="button" onClick={() => setOut(d)} className="v-btn v-btn-ghost !h-10 text-base">
                        {t('apps.signOut')}
                      </button>
                    ) : (
                      <span className="text-sm text-muted">{d.user ? t('apps.signedOut') : ''}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list?.more && (
        <div className="p-4 text-center">
          <button type="button" onClick={() => void load(page + 1)} className="v-btn v-btn-ghost">
            {t('apps.more')}
          </button>
        </div>
      )}
      <ConfirmDialog
        open={!!out}
        title={t('apps.signOutTitle')}
        body={t('apps.signOutBody', { name: out ? who(out) : '', interpolation: { escapeValue: false } })}
        confirmLabel={t('apps.signOutConfirm')}
        busyLabel={t('apps.working')}
        cancelLabel={t('apps.cancel')}
        danger
        onConfirm={async () => {
          if (!out?.sessionId) return;
          await authFetch(`/admin/apps/devices/${out.sessionId}/sign-out`, { method: 'POST' });
          setOut(null);
          await load(0);
          onChanged();
        }}
        onCancel={() => setOut(null)}
      />
    </section>
  );
}
