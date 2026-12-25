'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { Card } from '@/lib/client';
import { textOn } from '@/lib/color';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui/Sheet';
import ShareCard from '@/components/ShareCard';
import { ShareButtons, MoreWays } from '@/components/cards/PublishedSheet';

const ACT = 'mt-5 flex h-12 w-full items-center justify-center rounded-[14px] bg-white px-5 text-md font-semibold text-[#14171c] transition-colors hover:bg-white/90';

/** The owner's card as Home shows it: who it is in its own colour or cover, how it is doing, and the way to send it. */
export function MyCard({ card, opened, saved, left }: { card: Card; opened: string | null; saved: string | null; left: string | null }) {
  const { t } = useTranslation('dashboard');
  const [sharing, setSharing] = useState(false);
  const v = card.vcardData ?? {};
  const s = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const theme = (card.theme ?? {}) as Record<string, unknown>;
  const name = s(v.fullName) || card.slug;
  const photo = s(v.coverImage) || (theme.layout === 'spotlight' ? s(v.avatar) : '');
  const face = s(v.avatar);
  const color = s(theme.accent) || '#1557E6';
  const live = card.isPublished;

  return (
    <section data-testid="my-card" className="relative overflow-hidden rounded-[24px] p-5" style={{ background: photo ? '#0f141c' : color, color: photo ? '#fff' : textOn(color) }}>
      {photo && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-0 bg-[#0f141c]/55" />
        </>
      )}
      <div className="relative">
        <Link href={`/cards/${card.id}`} aria-label={t('home.editCard')} className="flex items-center gap-3.5">
          {face && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face} alt="" className="h-[68px] w-[68px] shrink-0 rounded-[18px] object-cover" />
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-2xl font-bold leading-snug">{name}</span>
            <span className="line-clamp-2 block text-md leading-snug opacity-90">{[s(v.title), s(v.company)].filter(Boolean).join(' · ')}</span>
          </span>
          <Icon name="edit" size={18} className="shrink-0 self-start opacity-80" />
        </Link>
        {live ? (
          <dl className="mt-5 grid grid-cols-3">
            {[
              { label: t('home.openedLabel'), value: opened },
              { label: t('home.savedLabel'), value: saved },
              { label: t('home.leftLabel'), value: left },
            ].map((x) => (
              <div key={x.label} className="flex min-w-0 flex-col-reverse">
                <dt className="truncate text-sm opacity-90">{x.label}</dt>
                <dd className="tabular text-3xl font-bold leading-tight">{x.value ?? '…'}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-5 text-lg font-medium">{t('home.draft')}</p>
        )}
        {live ? (
          <button type="button" onClick={() => setSharing(true)} className={ACT}>
            {t('home.shareTitle')}
          </button>
        ) : (
          <Link href={`/cards/${card.id}`} className={ACT}>
            {t('home.finish')}
          </Link>
        )}
      </div>
      <Sheet open={sharing} onClose={() => setSharing(false)} closeLabel={t('goals.close')} title={t('home.shareTitle')} subtitle={name}>
        <div className="space-y-4 text-ink">
          <ShareCard slug={card.slug} />
          <ShareButtons slug={card.slug} name={name} />
          <MoreWays id={card.id} />
        </div>
      </Sheet>
    </section>
  );
}

/** In its place while there is no card yet. */
export function NoCard() {
  const { t } = useTranslation('dashboard');
  return (
    <Link href="/cards?new=1" className="flex h-[200px] flex-col justify-end rounded-[28px] bg-accent p-6 text-white transition-colors hover:bg-accent/90">
      <Icon name="plus" size={26} />
      <span className="mt-auto text-2xl font-semibold">{t('home.make')}</span>
      <span className="mt-1 text-md text-white/90">{t('home.makeBody')}</span>
    </Link>
  );
}
