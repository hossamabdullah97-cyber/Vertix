'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { Card } from '@/lib/client';
import { textOn } from '@/lib/color';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui/Sheet';
import ShareCard from '@/components/ShareCard';
import { ShareButtons, SignatureLink } from '@/components/cards/PublishedSheet';

/**
 * The owner's card as Home shows it: its own cover, with how it is doing and
 * the way to send it on the same dark glass the card itself has.
 */
export function MyCard({ card, opened, saved }: { card: Card; opened: string | null; saved: string | null }) {
  const { t } = useTranslation('dashboard');
  const [sharing, setSharing] = useState(false);
  const v = card.vcardData ?? {};
  const s = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const theme = (card.theme ?? {}) as Record<string, unknown>;
  const name = s(v.fullName) || card.slug;
  const photo = s(v.coverImage) || (theme.layout === 'spotlight' ? s(v.avatar) : '');
  const color = s(theme.accent) || '#1557E6';
  const live = card.isPublished;

  return (
    <section data-testid="my-card" className="relative h-[268px] overflow-hidden rounded-[28px] md:h-[300px] xl:h-[340px]" style={{ background: photo ? '#0f141c' : color, color: photo ? '#fff' : textOn(color) }}>
      <Link href={`/cards/${card.id}`} aria-label={t('home.editCard')} className="absolute inset-0">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="block px-6 pt-6">
            <span className="line-clamp-2 block text-3xl font-semibold leading-tight">{name}</span>
            <span className="mt-1.5 line-clamp-2 block text-md opacity-85">{[s(v.title), s(v.company)].filter(Boolean).join(' · ')}</span>
          </span>
        )}
      </Link>
      <div className="pointer-events-none absolute inset-x-3.5 bottom-3.5 flex items-center gap-5 rounded-[22px] bg-[#0f141c]/60 px-[18px] py-3.5 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)] backdrop-blur-xl backdrop-saturate-150">
        {live ? (
          [
            { label: t('home.openedLabel'), value: opened },
            { label: t('home.savedLabel'), value: saved },
          ].map((x) => (
            <span key={x.label} className="min-w-0">
              <b className="tabular block text-3xl font-semibold leading-tight">{x.value ?? '…'}</b>
              <span className="block truncate text-sm text-white/85">{x.label}</span>
            </span>
          ))
        ) : (
          <span className="min-w-0 truncate text-lg font-medium">{t('home.draft')}</span>
        )}
        {live ? (
          <button type="button" onClick={() => setSharing(true)} className="pointer-events-auto ms-auto h-12 shrink-0 rounded-[15px] bg-white px-5 text-md font-semibold text-[#14171c] transition-colors hover:bg-white/90">
            {t('home.share')}
          </button>
        ) : (
          <Link href={`/cards/${card.id}`} className="pointer-events-auto ms-auto flex h-12 shrink-0 items-center rounded-[15px] bg-white px-5 text-md font-semibold text-[#14171c] transition-colors hover:bg-white/90">
            {t('home.finish')}
          </Link>
        )}
      </div>
      <Sheet open={sharing} onClose={() => setSharing(false)} closeLabel={t('goals.close')} title={t('home.shareTitle')} subtitle={name}>
        <div className="space-y-4 text-ink">
          <ShareCard slug={card.slug} />
          <ShareButtons slug={card.slug} name={name} />
          <SignatureLink id={card.id} />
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
