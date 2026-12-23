'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { authFetch, peek, type Card, type CardAction, type Section } from '@/lib/client';
import { Icon } from '@/components/Icon';
import { ShareButtons } from '@/components/cards/PublishedSheet';
import { PublicProfile } from '@/components/profile/PublicProfile';
import { useStudioProfile } from '@/components/preview/useStudioProfile';

const NONE: Section[] = [];

/**
 * Home while a card is live but nobody has answered it yet: the card itself
 * and the ways to send it, in place of a page of zeros. It gives way to the
 * numbers once there are some (see `early` in the dashboard).
 */
export function ShareFirst({ card, views }: { card: Card; views: string | null }) {
  const { t } = useTranslation('dashboard');
  // The list has the card's look; its buttons and sections come with the card itself.
  const [full, setFull] = useState<Card>(() => peek<Card>(`/cards/${card.id}`) ?? card);
  useEffect(() => {
    let live = true;
    authFetch<Card>(`/cards/${card.id}`).then((c) => live && setFull(c), () => undefined);
    return () => {
      live = false;
    };
  }, [card.id]);
  const [copied, setCopied] = useState(false);
  const name = ((card.vcardData?.fullName as string) || card.slug).trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/c/${card.slug}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the other ways are beside it */
    }
  };

  return (
    <section data-testid="share-first" className="v-card grid overflow-hidden md:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col p-5 sm:p-8">
        <h3 className="text-2xl font-semibold tracking-tight text-ink rtl:tracking-normal">{t('shareFirst.title')}</h3>
        <p className="mt-2 max-w-md text-base leading-relaxed text-muted">{t('shareFirst.body')}</p>
        <div className="mt-6 max-w-md space-y-2">
          <ShareButtons slug={card.slug} name={name} />
          <div className="grid grid-cols-2 gap-2">
            <Link href="/meet" className="v-btn v-btn-ghost !h-11">
              <Icon name="qr" size={16} /> {t('shareFirst.qr')}
            </Link>
            <button type="button" onClick={() => void copy()} className="v-btn v-btn-ghost !h-11">
              <Icon name={copied ? 'check' : 'copy'} size={16} /> <span aria-live="polite">{t(copied ? 'shareFirst.copied' : 'shareFirst.copy')}</span>
            </button>
          </div>
        </div>
        <p className="mt-6 text-sm text-muted md:mt-auto md:pt-6">{views ? t('shareFirst.views', { value: views }) : t('shareFirst.after')}</p>
      </div>
      {/* The top of the real card, fading out; the whole of it is one tap away. */}
      <Link href={`/cards/${card.id}`} aria-label={t('shareFirst.edit')} className="group relative block h-[320px] overflow-hidden border-t border-line bg-elevated px-8 pt-6 md:h-auto md:min-h-[400px] md:border-s md:border-t-0">
        <div className="absolute inset-x-0 top-6 flex justify-center">
          {/* Drawn at a phone's width and made smaller, so it breaks its lines as the card does. */}
          <div inert aria-hidden style={{ width: 390, zoom: 0.7 }} className="shrink-0 overflow-clip rounded-t-[22px] shadow-lg ring-1 ring-line transition-transform duration-200 group-hover:-translate-y-1">
            <CardPreview card={full} />
          </div>
        </div>
        <span aria-hidden className="absolute inset-x-0 bottom-0 flex h-24 items-end justify-center bg-gradient-to-t from-elevated to-transparent pb-4">
          <span className="flex items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-xs font-medium text-ink shadow-sm ring-1 ring-line">
            <Icon name="edit" size={13} /> {t('shareFirst.edit')}
          </span>
        </span>
      </Link>
    </section>
  );
}

function CardPreview({ card }: { card: Card }) {
  const profile = useStudioProfile({ card, sections: card.sections ?? NONE, actions: (card.actions ?? []) as CardAction[], slug: card.slug });
  return <PublicProfile profile={profile} preview inline />;
}
