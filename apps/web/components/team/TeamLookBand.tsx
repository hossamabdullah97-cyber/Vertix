'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { TEAM_LOCKS, teamLookOf, withTeamLook } from '@vertex/shared';
import type { Card } from '@/lib/client';
import { formatList } from '@/lib/format';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { CardThumb } from '@/components/cards/CardThumb';
import { OrgMark } from '@/components/OrgMark';

export interface LookOrg {
  id: string;
  name: string;
  branding: Record<string, unknown> | null;
}

/**
 * The company's look on its team's cards: what is the same on all of them,
 * the cards as they are now, and the way to change it (on a card, where the
 * whole team's is set).
 */
export function TeamLookBand({ org, cards, editCardId }: { org: LookOrg; cards: Card[]; editCardId: string }) {
  const { t } = useTranslation(['teams', 'cardEditor']);
  const { locale } = useLocale();
  const team = teamLookOf(org.branding);
  const kept = TEAM_LOCKS.filter((k) => team?.locks[k]).map((k) => t(`cardEditor:look.team.${k}`));
  return (
    <section className="v-card mt-4 flex flex-wrap items-center gap-x-5 gap-y-4 p-4 sm:p-5" data-testid="team-look">
      <OrgMark name={org.name} branding={org.branding} size={48} />
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold text-ink">{t('look.title')}</h2>
        <p className="mt-0.5 text-md leading-snug text-muted">{kept.length ? t('look.kept', { parts: formatList(kept, locale) }) : t('look.none')}</p>
      </div>
      <span className="hidden gap-2 lg:flex" aria-hidden>
        {cards.slice(0, 5).map((c) => (
          <CardThumb key={c.id} tall card={withTeamLook({ theme: c.theme, vcardData: c.vcardData }, org.branding)} />
        ))}
      </span>
      <Link href={`/cards/${editCardId}?tab=brand`} className="v-btn v-btn-ghost !h-11 max-sm:w-full">
        {t(kept.length ? 'look.change' : 'look.set')}
      </Link>
    </section>
  );
}
