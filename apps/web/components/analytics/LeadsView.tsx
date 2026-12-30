'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { isLostStage, formatMoney, sourceMeta, stageKey, type Stage } from '@/lib/crm';
import type { LeadSummary } from '@/lib/lead-lists';
import { shareOf } from '@/lib/analytics';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import { BarList, PANEL, PanelEmpty, PanelHeader } from './parts';

type PipelineStage = Stage & { isWon?: boolean };

/** Leads that arrived in the period: where they are now and where they came from. */
export function LeadsView({ summary, stages }: { summary: LeadSummary | null; stages: PipelineStage[] }) {
  const { t } = useTranslation('analytics');
  const { locale } = useLocale();
  const fmt = (n: number) => formatNumber(n, locale);

  if (!summary) return <div className="v-skeleton h-64 w-full rounded-[24px]" />;
  const { total } = summary;

  if (total === 0) {
    return (
      <section className={PANEL}>
        <PanelHeader title={t('leads.title')} />
        <PanelEmpty action={<Link href="/leads" className="v-btn v-btn-ghost">{t('leads.open')}</Link>}>{t('leads.empty')}</PanelEmpty>
      </section>
    );
  }

  // A lead in no stage is counted in the first one, as the list shows it.
  const byStage = [...stages].sort((a, b) => a.order - b.order).map((stage) => ({ stage, ...(summary.byStage[stage.id] ?? { count: 0, value: 0 }) }));
  const add = (list: typeof byStage, k: 'count' | 'value') => list.reduce((n, x) => n + x[k], 0);
  const won = byStage.filter((x) => x.stage.isWon);
  const wonCount = add(won, 'count');
  const wonValue = add(won, 'value');
  const openValue = add(byStage.filter((x) => !x.stage.isWon && !isLostStage(x.stage)), 'value');
  const temps = (['HOT', 'WARM', 'COLD'] as const).map((temp) => ({ temp, count: summary.byTemperature[temp] ?? 0 }));

  return (
    <div className="space-y-4">
      <p className="text-md text-muted">
        <span className="font-medium text-ink">{t('leads.summary.new', { count: total, value: fmt(total) })}</span>
        <span className="mx-2 text-faint" aria-hidden>
          ·
        </span>
        {t('leads.summary.won', { count: wonCount, value: fmt(wonCount), pct: fmt(Math.round(shareOf(wonCount, total))) })}
        {wonValue > 0 && ` (${formatMoney(wonValue, locale)})`}
        {openValue > 0 && (
          <>
            <span className="mx-2 text-faint" aria-hidden>
              ·
            </span>
            {t('leads.summary.open', { value: formatMoney(openValue, locale) })}
          </>
        )}
      </p>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <section className="v-panel overflow-hidden !p-0">
          <PanelHeader
            title={t('leads.byStage')}
            action={
              <Link href="/leads" className="v-hit text-md font-medium text-accent">
                {t('leads.open')}
              </Link>
            }
          />
          <BarList
            max={total}
            rows={byStage.map(({ stage, count, value }) => ({
                key: stage.id,
                label: (
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: stage.color || 'hsl(var(--v-faint))' }} />
                    <span className="truncate">{t(`crm:${stageKey(stage.name)}`, stage.name)}</span>
                  </span>
                ),
                value: count,
                aside: value > 0 ? formatMoney(value, locale) : '',
              }))}
          />
        </section>

        <section className="v-panel overflow-hidden !p-0">
          <PanelHeader title={t('leads.bySource')} />
          <BarList
            max={total}
            rows={summary.sources.map(({ source, count }) => ({
                key: source,
                label: t(`crm:sources.${source}`, sourceMeta(source).label),
                value: count,
                aside: `${fmt(Math.round(shareOf(count, total)))}%`,
              }))}
          />
        </section>

        <section className="v-panel overflow-hidden !p-0 lg:col-span-2 xl:col-span-1">
          <PanelHeader title={t('leads.byTemperature')} />
          <BarList
            max={total}
            rows={temps.map(({ temp, count }) => ({
              key: temp,
              label: t(`crm:temperature.${temp.toLowerCase()}`),
              value: count,
              aside: `${fmt(Math.round(shareOf(count, total)))}%`,
            }))}
          />
        </section>
      </div>
    </div>
  );
}
