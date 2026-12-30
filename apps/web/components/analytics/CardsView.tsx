'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { authFetch, type Card } from '@/lib/client';
import { shareOf, type CardNumbers, type Did } from '@/lib/analytics';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import { CardThumb } from '@/components/cards/CardThumb';
import { Num, PanelEmpty, PanelHeader } from './parts';

type SortKey = 'VIEW' | 'CLICK' | 'SAVE' | 'SHARE' | 'NFC_SCAN' | 'leads' | 'saveRate';

/**
 * Every card side by side over its whole life, in people: whoever opened a
 * card ten times is one. The period above does not change it, and it says so.
 */
export function CardsView({ cards, leads }: { cards: Card[]; /** By card id; null while it is on its way. */ leads: Record<string, number> | null }) {
  const { t } = useTranslation('analytics');
  const { locale } = useLocale();
  // undefined while on its way, null when it could not be read.
  const [stats, setStats] = useState<Record<string, CardNumbers> | null | undefined>(undefined);
  const [sort, setSort] = useState<SortKey>('VIEW');

  useEffect(() => {
    let alive = true;
    authFetch<Record<string, CardNumbers>>('/analytics/cards').then(
      (x) => alive && setStats(x),
      () => alive && setStats(null),
    );
    return () => {
      alive = false;
    };
  }, []);
  const people = (c: Card, k: Did) => stats && (stats[c.id]?.people[k] ?? 0);

  const valueOf = (c: Card, key: SortKey): number => {
    if (key === 'leads') return leads?.[c.id] ?? 0;
    if (key === 'saveRate') return shareOf(people(c, 'SAVE') ?? 0, people(c, 'VIEW') ?? 0);
    return people(c, key) ?? -1;
  };
  const rows = [...cards].sort((a, b) => valueOf(b, sort) - valueOf(a, sort));

  if (cards.length === 0) {
    return (
      <section className="v-card">
        <PanelHeader title={t('cards.title')} />
        <PanelEmpty action={<Link href="/cards?new=1" className="v-btn">{t('cards.create')}</Link>}>{t('cards.empty')}</PanelEmpty>
      </section>
    );
  }

  const columns: { key: SortKey; label: string; className?: string }[] = [
    { key: 'VIEW', label: t('metrics.VIEW') },
    { key: 'CLICK', label: t('metrics.CLICK'), className: 'hidden sm:table-cell' },
    { key: 'SAVE', label: t('metrics.SAVE'), className: 'hidden sm:table-cell' },
    { key: 'SHARE', label: t('metrics.SHARE'), className: 'hidden lg:table-cell' },
    { key: 'NFC_SCAN', label: t('metrics.NFC_SCAN'), className: 'hidden md:table-cell' },
    { key: 'leads', label: t('metrics.LEADS') },
    { key: 'saveRate', label: t('cards.saveRate'), className: 'hidden lg:table-cell' },
  ];

  return (
    <section className="v-card overflow-hidden">
      <PanelHeader title={t('cards.title')} meta={t('cards.meta')} />
      <p className="px-4 pb-3 text-xs text-faint">{t('cards.note')}</p>
      <div className="overflow-x-auto">
        <table className="v-table">
          <thead>
            <tr>
              <th>{t('cards.card')}</th>
              {columns.map((col) => (
                <th key={col.key} className={`!text-end ${col.className ?? ''}`} aria-sort={sort === col.key ? 'descending' : 'none'}>
                  <button onClick={() => setSort(col.key)} className={`inline-flex min-h-11 items-center gap-1 sm:min-h-0 ${sort === col.key ? 'text-ink' : 'hover:text-ink'}`}>
                    {col.label}
                    {sort === col.key && <span aria-hidden>↓</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const pick = (k: Did) => people(c, k);
              const name = ((c.vcardData?.fullName as string) || '').trim();
              return (
                <tr key={c.id}>
                  <td className="w-full max-w-0">
                    <Link href={`/cards/${c.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                      <CardThumb card={c} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{name || `/c/${c.slug}`}</span>
                        <span dir="ltr" className="block truncate text-start font-mono text-xs text-faint rtl:text-right">
                          /c/{c.slug}
                        </span>
                      </span>
                    </Link>
                  </td>
                  {columns.map((col) => (
                    <td key={col.key} className={`text-end ${col.className ?? ''}`}>
                      {col.key === 'leads' ? (
                        <Num value={leads === null ? undefined : leads?.[c.id] ?? 0} />
                      ) : col.key === 'saveRate' ? (
                        stats === undefined ? (
                          <Num value={undefined} />
                        ) : !pick('VIEW') ? (
                          <span className="text-faint">—</span>
                        ) : (
                          `${formatNumber(Math.round(shareOf(pick('SAVE') ?? 0, pick('VIEW') ?? 0)), locale)}%`
                        )
                      ) : (
                        <Num value={pick(col.key)} />
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
