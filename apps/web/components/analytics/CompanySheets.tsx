'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { LostReason } from '@vertex/shared';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { useOccasionRange } from '@/components/occasions/OccasionsSheet';
import { LostReasonSheet } from '@/components/crm/LostReason';
import { Sheet } from '@/components/ui/Sheet';
import { authFetch } from '@/lib/client';
import { peoplePath, pounds, readCost, elapsed, type CompanyReport, type ReportLead, type ReportList } from '@/lib/company-report';
import { currencyLabel, whatsappHref } from '@/lib/crm';
import { formatNumber, formatRelativeTime } from '@/lib/format';

const SHOWN = 30;

/** The people behind one of the report's numbers, each a tap from a message, and for those waiting a nudge to whoever has them. */
export function PeopleSheet({ list, onClose }: { list: { key: ReportList; member?: string; name?: string } | null; onClose: (changed: boolean) => void }) {
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  const [shown, setShown] = useState(list);
  const [data, setData] = useState<{ total: number; items: ReportLead[] } | null>(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<Record<string, true>>({});
  const [reminder, setReminder] = useState<{ busy?: boolean; said?: string }>({});
  const [asking, setAsking] = useState<ReportLead | null>(null);
  const changed = Object.keys(done).length > 0;
  const close = useCallback(() => onClose(changed), [onClose, changed]);

  useEffect(() => {
    if (!list) return;
    setShown(list);
    setData(null);
    setError('');
    setAll(false);
    setDone({});
    setReminder({});
    let alive = true;
    authFetch<{ total: number; items: ReportLead[] }>(peoplePath(list.key, list.member)).then(
      (d) => alive && setData(d),
      (e) => alive && setError((e as Error).message),
    );
    return () => {
      alive = false;
    };
  }, [list]);

  const key = shown?.key ?? 'waiting';
  const nameOf = (l: ReportLead) => l.name || l.company || l.email || l.phone || t('people.noName');
  const reached = (l: ReportLead, channel: 'WHATSAPP' | 'CALL' | 'EMAIL') => {
    setDone((d) => ({ ...d, [l.id]: true }));
    void authFetch(`/leads/${l.id}/contact`, { method: 'POST', body: JSON.stringify({ channel }), keepalive: true }).catch(() => undefined);
  };
  const because = async (l: ReportLead, lostReason: LostReason) => {
    setAsking(null);
    try {
      await authFetch(`/leads/${l.id}`, { method: 'PATCH', body: JSON.stringify({ lostReason }) });
      setDone((d) => ({ ...d, [l.id]: true }));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  async function remind() {
    setReminder({ busy: true });
    try {
      const r = await authFetch<{ people: number; again: boolean }>('/reports/company/remind', { method: 'POST' });
      setReminder({ said: r.again ? t('people.again') : t('people.reminded', { count: r.people }) });
    } catch (e) {
      setReminder({ said: (e as Error).message });
    }
  }

  // With a reason given, it is no longer one without.
  const items = (data?.items ?? []).filter((l) => !(key === 'unexplained' && done[l.id]));
  const rows = all ? items : items.slice(0, SHOWN);
  const more = (data?.total ?? 0) - (data?.items.length ?? 0) + items.length - rows.length;

  return (
    <>
      <Sheet
        open={!!list}
        onClose={close}
        closeLabel={t('people.close')}
        title={t(`people.${key}`)}
        subtitle={data ? [t('count.' + (key === 'waiting' || key === 'returned' ? 'leads' : 'deals'), { count: data.total }), shown?.name].filter(Boolean).join(locale === 'ar' ? '، ' : ', ') : undefined}
        footer={
          key === 'waiting' && !shown?.member && !!items.length ? (
            reminder.said ? (
              <p role="status" className="py-2.5 text-center text-md text-ink">
                {reminder.said}
              </p>
            ) : (
              <button type="button" onClick={remind} disabled={reminder.busy} className="v-btn !h-12 w-full">
                {t(reminder.busy ? 'people.reminding' : 'people.remind')}
              </button>
            )
          ) : undefined
        }
      >
        {error && (
          <p role="alert" className="mb-3 text-md text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        {!data && !error && (
          <div role="status" aria-label={t('common:states.loading')} className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="v-skeleton h-14 w-full rounded-[14px]" />
            ))}
          </div>
        )}
        {data && !items.length && <p className="py-6 text-center text-md text-muted">{t('people.none')}</p>}
        <ul className="-mt-2 divide-y divide-line" data-testid="report-people">
          {rows.map((l) => {
            const name = nameOf(l);
            const chat = l.phone ? whatsappHref(l.phone) : null;
            const under = [t(`sources.${l.source}`), l.person ? t('people.with', { name: l.person.name || l.person.email }) : '', l.value > 0 ? pounds(l.value, locale) : ''].filter(Boolean).join(' · ');
            return (
              <li key={l.id} className="flex items-center gap-3 py-2.5">
                <Link href={`/leads?lead=${encodeURIComponent(l.id)}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar user={{ name, email: l.email ?? '', avatarUrl: l.photoUrl }} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-md font-semibold text-ink">{name}</span>
                    <span className="block truncate text-sm text-muted">{under}</span>
                  </span>
                </Link>
                {!done[l.id] && (
                  <span className={`shrink-0 whitespace-nowrap rounded-[9px] px-2 py-0.5 text-sm font-medium ${key === 'waiting' ? 'bg-[#fdeae7] text-[#a32a1a] dark:bg-[#3b1a15] dark:text-[#f2a598]' : 'bg-elevated text-muted'}`}>
                    {key === 'returned' ? formatRelativeTime(l.since, locale) : elapsed(l.since, locale)}
                  </span>
                )}
                {done[l.id] ? (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center text-[#12693a] dark:text-[#86d5a5]">
                    <Icon name="check" size={20} />
                  </span>
                ) : key === 'unexplained' ? (
                  <button type="button" onClick={() => setAsking(l)} className="v-btn v-btn-ghost shrink-0">
                    {t('ask.why')}
                  </button>
                ) : chat ? (
                  <a href={chat} target="_blank" rel="noopener noreferrer" onClick={() => reached(l, 'WHATSAPP')} aria-label={t('people.chat', { name })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-[#e7f7ed] text-[#14833b] dark:bg-[#13301f] dark:text-[#86d5a5]">
                    <Icon name="whatsapp" size={20} />
                  </a>
                ) : l.phone ? (
                  <a href={`tel:${l.phone}`} onClick={() => reached(l, 'CALL')} aria-label={t('people.call', { name })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-elevated text-ink">
                    <Icon name="phone" size={19} />
                  </a>
                ) : l.email ? (
                  <a href={`mailto:${l.email}`} onClick={() => reached(l, 'EMAIL')} aria-label={t('people.email', { name })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-elevated text-ink">
                    <Icon name="mail" size={19} />
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
        {more > 0 &&
          (all || items.length <= SHOWN ? (
            <p className="py-3 text-md text-muted">{t('people.more', { count: more })}</p>
          ) : (
            <button type="button" onClick={() => setAll(true)} className="flex min-h-11 items-center text-md font-semibold text-accent">
              {t('people.more', { count: more })}
            </button>
          ))}
      </Sheet>
      <LostReasonSheet open={!!asking} who={asking ? [nameOf(asking), asking.value > 0 ? pounds(asking.value, locale) : ''].filter(Boolean).join(locale === 'ar' ? '، ' : ', ') : ''} skip={false} onClose={() => setAsking(null)} onPick={(r) => asking && void because(asking, r)} />
    </>
  );
}

/** What an occasion cost, once: the report then says what each pound brought back. */
export function CostSheet({ open, occasion, onClose, onSaved }: { open: boolean; occasion: CompanyReport['occasion']; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('company');
  const { locale } = useLocale();
  const range = useOccasionRange();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setText(occasion?.cost ? formatNumber(occasion.cost, locale) : '');
    setError('');
  }, [open, occasion, locale]);
  if (!occasion) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cost = readCost(text);
    if (cost === undefined) return setError(t('cost.bad'));
    setBusy(true);
    setError('');
    try {
      await authFetch(`/orgs/occasions/${occasion!.id}`, { method: 'PATCH', body: JSON.stringify({ cost }) });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('people.close')} title={t('cost.title')} subtitle={`${occasion.name}${locale === 'ar' ? '، ' : ', '}${range(occasion)}`}>
      <form onSubmit={save} noValidate>
        <label htmlFor="occasion-cost" className="mb-1.5 block text-md font-medium text-ink">
          {t('cost.label')}
        </label>
        <div className="relative">
          <input id="occasion-cost" className="v-field !h-[52px] !pe-16 !text-xl font-semibold" value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" autoComplete="off" autoFocus aria-invalid={!!error || undefined} aria-describedby="occasion-cost-hint" />
          <span className="pointer-events-none absolute inset-y-0 end-4 flex items-center text-md text-muted">{currencyLabel(locale)}</span>
        </div>
        <p id="occasion-cost-hint" className={`mt-2 text-sm leading-relaxed ${error ? 'text-red-700 dark:text-red-300' : 'text-muted'}`} role={error ? 'alert' : undefined}>
          {error || t('cost.hint')}
        </p>
        <button type="submit" disabled={busy} className="v-btn mt-4 !h-12 w-full">
          {t(busy ? 'cost.saving' : 'cost.save')}
        </button>
      </form>
    </Sheet>
  );
}
