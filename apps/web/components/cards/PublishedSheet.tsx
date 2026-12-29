'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/ui/Sheet';
import { Icon } from '@/components/Icon';
import ShareCard from '@/components/ShareCard';

/** Sending a live card on: WhatsApp first, as most cards in Egypt travel, then the phone's own share sheet (or email). */
export function ShareButtons({ slug, name }: { slug: string; name: string }) {
  const { t } = useTranslation('cardEditor');
  const [canShare, setCanShare] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === 'function');
  }, []);

  const url = `${origin}/c/${slug}`;
  const text = t('published.shareText', { name });
  const share = () => navigator.share({ title: name, text, url }).catch(() => {});

  return (
    <div className="grid grid-cols-2 gap-2">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
        target="_blank"
        rel="noreferrer"
        className="v-btn !h-[52px] !bg-[#25d366] text-md !text-[#0b2e18] !shadow-none"
      >
        <Icon name="whatsapp" size={16} /> {t('published.whatsapp')}
      </a>
      {canShare ? (
        <button onClick={share} className="v-btn v-btn-ghost !h-[52px] text-md">
          <Icon name="share" size={16} /> {t('published.more')}
        </button>
      ) : (
        <a href={`mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent(`${text} ${url}`)}`} className="v-btn v-btn-ghost !h-[52px] text-md">
          <Icon name="mail" size={16} /> {t('published.email')}
        </a>
      )}
    </div>
  );
}

/** Where else a card goes from here: under every email, and on an NFC card. */
export function MoreWays({ id }: { id: string }) {
  const { t } = useTranslation('cardEditor');
  const ways = [
    { href: `/tags?add=1&card=${id}`, icon: 'tag', label: t('nfc.link'), hint: t('nfc.linkHint') },
    { href: `/cards/${id}/signature`, icon: 'mail', label: t('signature.open'), hint: t('signature.linkHint') },
    { href: `/cards/${id}/backdrop`, icon: 'monitor', label: t('backdrop.open'), hint: t('backdrop.linkHint') },
  ];
  return (
    <div className="space-y-2">
      {ways.map((w) => (
        <Link key={w.icon} href={w.href} className="flex min-h-[60px] items-center gap-3 rounded-[15px] bg-elevated px-4 py-2.5 transition-colors hover:bg-line">
          <Icon name={w.icon} size={20} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="block text-md font-medium text-ink">{w.label}</span>
            <span className="block text-sm text-muted">{w.hint}</span>
          </span>
          <Icon name="chevron-down" size={16} className="shrink-0 -rotate-90 text-muted rtl:rotate-90" />
        </Link>
      ))}
    </div>
  );
}

/**
 * Shown once a card goes live: its link and QR, and the quickest ways to send
 * it on, so publishing ends with the card in someone's hands.
 */
export function PublishedSheet({ open, onClose, id, slug, name }: { open: boolean; onClose: () => void; id: string; slug: string; name: string }) {
  const { t } = useTranslation('cardEditor');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      closeLabel={t('templates.close')}
      title={t('published.title')}
      subtitle={t('published.subtitle')}
      footer={
        <button onClick={onClose} className="v-btn v-btn-ghost !h-[52px] w-full text-md">
          {t('published.done')}
        </button>
      }
    >
      <div className="space-y-4">
        <ShareCard slug={slug} />
        <ShareButtons slug={slug} name={name} />
        <MoreWays id={id} />
      </div>
    </Sheet>
  );
}
