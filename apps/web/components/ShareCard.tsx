'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCode, downloadQrPng } from '@/components/QRCode';
import { Icon } from '@/components/Icon';

/** Editor share panel: QR of the public profile + copy link + download. */
export default function ShareCard({ slug }: { slug: string }) {
  const { t } = useTranslation('cardEditor');
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const url = `${origin}/c/${slug}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-center rounded-[26px] bg-elevated p-6">
        <div className="rounded-[18px] bg-white p-3.5">
          <QRCode value={url || 'https://vertex.dev'} size={196} />
        </div>
      </div>
      <div className="flex min-h-[52px] items-center gap-1 rounded-[15px] bg-elevated pe-1 ps-4">
        <span dir="ltr" className="min-w-0 flex-1 truncate text-start text-sm text-ink rtl:text-right">
          {url.replace(/^https?:\/\//, '') || '…'}
        </span>
        <button type="button" onClick={copy} aria-label={t('share.copyLink')} title={t('share.copyLink')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-accent">
          <Icon name={copied ? 'check' : 'copy'} size={18} />
        </button>
        <button type="button" onClick={() => downloadQrPng(url, `${slug}-qr.png`)} aria-label={t('share.download')} title={t('share.download')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-accent">
          <Icon name="download" size={18} />
        </button>
      </div>
    </div>
  );
}
