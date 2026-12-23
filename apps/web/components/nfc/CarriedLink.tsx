'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChipCard } from '@vertex/shared';
import { VMark } from '@/components/brand/VMark';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { ChipStage } from '@/components/nfc/ChipStage';
import { LinkChip } from '@/components/nfc/LinkChip';
import { openPost } from '@/lib/client';

/** One card and its chip, on a page that asks for nothing else. */
export function CarriedLink({ ticket, lang }: { ticket: string; lang: 'ar' | 'en' | null }) {
  const { t } = useTranslation('nfc');
  const { locale, setLocale } = useLocale();
  const [card, setCard] = useState<ChipCard | null>(null);
  const [error, setError] = useState('');

  // In the language it was opened from; this browser may never have been here.
  useEffect(() => {
    if (lang && lang !== locale) setLocale(lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);
  useEffect(() => {
    openPost<ChipCard>('/nfc/tickets/open', { ticket: ticket || 'none' }).then(setCard, (e: Error) => setError(e.message));
  }, [ticket]);

  return (
    <main className="v-calm flex min-h-[100dvh] flex-col items-center bg-surface px-4 pb-10 pt-6 text-ink md:justify-center md:bg-canvas">
      <div className="w-full max-w-[440px] md:rounded-[30px] md:bg-surface md:p-6">
        <p className="mb-5 flex items-center gap-2 text-md font-medium">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-accent text-white">
            <VMark size={16} />
          </span>
          {card ? t('link.carriedFor', { name: card.name || `/c/${card.slug}` }) : 'Vertex Connect'}
        </p>
        {error ? (
          <ChipStage mood="bad" title={t('link.carriedOver')} body={error} />
        ) : card ? (
          <LinkChip cardId={card.id} ticket={ticket} />
        ) : (
          <div className="v-skeleton h-[420px] rounded-[26px]" />
        )}
      </div>
    </main>
  );
}
