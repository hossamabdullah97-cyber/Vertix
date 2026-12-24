'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { Card } from '@/lib/client';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { Stage } from '@/components/ui/Stage';
import ShareCard from '@/components/ShareCard';
import { ShareButtons, MoreWays } from '@/components/cards/PublishedSheet';

/**
 * The top of Home: the card's owner on their card's colour or cover, how the
 * card is doing, and the way to send it.
 */
export function MyCard({ card, opened, saved, left }: { card: Card; opened: string | null; saved: string | null; left: string | null }) {
  const { t } = useTranslation('dashboard');
  const [sharing, setSharing] = useState(false);
  const v = card.vcardData ?? {};
  const s = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const theme = (card.theme ?? {}) as Record<string, unknown>;
  const name = s(v.fullName) || card.slug;
  const role = [s(v.title), s(v.company)].filter(Boolean).join(' · ');
  const face = s(v.avatar);
  const live = card.isPublished;

  return (
    <Stage data-testid="my-card" color={s(theme.accent) || '#1557E6'} photo={s(v.coverImage)}>
      <div className="flex flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-end lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
          {face && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face} alt="" className="h-28 w-28 shrink-0 rounded-[28px] object-cover sm:h-[148px] sm:w-[148px] sm:rounded-[34px]" />
          )}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-4xl font-bold leading-[1.35] sm:text-[36px]">{name}</p>
            {role && <p className="line-clamp-2 text-lg opacity-90">{role}</p>}
            <div className="mt-5 flex flex-wrap gap-2.5">
              {live ? (
                <button type="button" onClick={() => setSharing(true)} className="v-over v-over-light max-sm:flex-1 sm:min-w-[190px]">
                  <Icon name="send" size={18} /> {t('home.shareTitle')}
                </button>
              ) : (
                <Link href={`/cards/${card.id}`} className="v-over v-over-light max-sm:flex-1 sm:min-w-[190px]">
                  {t('home.finish')}
                </Link>
              )}
              <Link href={`/cards/${card.id}`} aria-label={t('home.editCard')} className="v-over">
                <Icon name="edit" size={18} /> <span className="max-sm:hidden">{t('home.editCard')}</span>
              </Link>
            </div>
          </div>
        </div>
        {live ? (
          <div className="shrink-0 rounded-[24px] lg:min-w-[340px]">
            <dl aria-label={t('home.lastDays')} className="grid grid-cols-3 rounded-[24px] bg-[rgb(12_18_34/0.34)] py-4 text-center text-white shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.25)] [&>*+*]:border-s [&>*+*]:border-white/20 [[data-pale]_&]:bg-[rgb(11_15_25/0.06)] [[data-pale]_&]:text-[#14171c] [[data-pale]_&]:shadow-none [[data-pale]_&>*+*]:border-black/10">
              {[
                { label: t('home.openedLabel'), value: opened },
                { label: t('home.savedLabel'), value: saved },
                { label: t('home.leftLabel'), value: left },
              ].map((x) => (
                <div key={x.label} className="flex min-w-0 flex-col-reverse px-2">
                  <dt className="truncate text-sm opacity-90">{x.label}</dt>
                  <dd className="tabular text-3xl font-bold leading-tight">{x.value ?? '…'}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <span className="v-over pointer-events-none shrink-0 self-start lg:self-end">{t('home.draft')}</span>
        )}
      </div>
      <Sheet open={sharing} onClose={() => setSharing(false)} closeLabel={t('goals.close')} title={t('home.shareTitle')} subtitle={name}>
        <div className="space-y-4 text-ink">
          <ShareCard slug={card.slug} />
          <ShareButtons slug={card.slug} name={name} />
          <MoreWays id={card.id} />
        </div>
      </Sheet>
    </Stage>
  );
}

/** In its place while there is no card yet. */
export function NoCard() {
  const { t } = useTranslation('dashboard');
  return (
    <Stage className="p-6 sm:p-8">
      <p className="text-4xl font-bold leading-[1.35]">{t('home.make')}</p>
      <p className="mt-1 max-w-lg text-lg text-white/90">{t('home.makeBody')}</p>
      <Link href="/cards?new=1" className="v-over v-over-light mt-6">
        <Icon name="plus" size={18} /> {t('home.make')}
      </Link>
    </Stage>
  );
}
