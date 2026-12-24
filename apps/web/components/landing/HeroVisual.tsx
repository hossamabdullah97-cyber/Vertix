'use client';

import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import type { ProfileData } from '@/lib/profile';
import { qrLookOf } from '@/lib/qr-art';
import { lookOf } from '@/lib/look';
import { LOOKS, isArabic, lookPhoto, tryLook, type TriedCard } from '@/lib/try-card';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { Icon } from '@/components/Icon';
import { VMark } from '@/components/brand/VMark';
import { Phone } from './Phone';
import { Contactless } from './shared';

const NOTHING: TriedCard = { name: '', title: '', look: LOOKS[0].key };

/**
 * The real public card, filled with a sample person or the visitor, in a phone; the NFC card
 * that opens it; and the lead it just brought in. Illustration only: nothing
 * in it can be focused or pressed.
 */
export function HeroVisual({ card = NOTHING }: { card?: TriedCard }) {
  const { t } = useTranslation('landing');
  const { locale } = useLocale();
  const { name, title } = card;
  const mine = !!(name || title);
  const look = tryLook(card.look);
  const { accent } = look;
  const mode = 'light';
  const coverImage = lookPhoto(look);
  // In the script the name is written in, as the real one will be.
  const lang = name ? (isArabic(name) ? 'ar' : 'en') : locale;
  // The visitor's own, or the sample person's until they type.
  const who = name || t(mine ? 'try.name' : 'sample.name');
  const job = title || (mine ? '' : t('sample.title'));
  const reduce = useReducedMotion();
  const profile = useMemo<ProfileData>(
    () => ({
      slug: 'mariam-khaled',
      name: who,
      title: job,
      company: '',
      about: mine ? '' : t('sample.about'),
      greeting: '',
      avatar: '',
      coverImage,
      look: lookOf({ accent, mode, coverH: 320 }),
      qr: qrLookOf(null),
      coverStyle: 'solid',
      layout: 'classic',
      accent,
      mode,
      lang,
      langs: [lang],
      circle: true,
      // The visitor's own shows what a free card has: no verified mark, nothing of the sample person's.
      verified: !mine,
      brand: null,
      wallet: { apple: false, google: false },
      privacyUrl: null,
      linkStyle: 'icons',
      font: 'modern',
      openInApp: false,
      meta: { available: 'now', location: mine ? '' : t('sample.location'), languages: '', responseTime: '' },
      profileName: null,
      trade: null,
      actions: [
        { id: 'call', type: 'CALL', order: 0, config: { phone: '+20 100 000 0000' } },
        { id: 'whatsapp', type: 'WHATSAPP', order: 1, config: { phone: '+201000000000' } },
        { id: 'linkedin', type: 'LINKEDIN', order: 3, config: { url: `https://linkedin.com/in/${mine ? 'your-name' : 'mariam-khaled'}` } },
        { id: 'instagram', type: 'WEBSITE', order: 4, config: { url: `https://instagram.com/${mine ? 'your.name' : 'nilestudio'}` } },
      ],
      paymentLinks: [],
      sections: [],
    }),
    [t, mine, who, job, accent, coverImage, lang],
  );

  const enter = (delay: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease: [0.2, 0.7, 0.2, 1] as [number, number, number, number] } };

  return (
    <figure aria-label={t('sample.label')} className="relative mx-auto h-[252px] w-full max-w-[540px] max-sm:overflow-hidden sm:h-[620px]">
      <div aria-hidden className="pointer-events-none select-none">
        {/* The NFC card, behind the phone. */}
        <motion.div {...enter(0.15)} className="absolute start-2 top-[300px] hidden sm:block">
          <div className="w-[236px] -rotate-[8deg] rtl:rotate-[8deg]">
            <ChipCard name={who} title={job} />
          </div>
        </motion.div>

        <div className="absolute start-1/2 top-4 -translate-x-1/2 rtl:translate-x-1/2 sm:top-6">
          <Phone profile={profile} />
        </div>

        {/* The lead it brought in. */}
        <motion.div {...enter(0.7)} className="absolute bottom-[88px] end-2 hidden sm:block">
          <div className="flex w-[264px] items-center gap-3 rounded-[20px] bg-surface p-3.5 shadow-[0_16px_40px_-16px_rgba(20,23,28,0.35)]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent text-white">
              <Icon name="calendar" size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-md leading-snug text-ink">
                <span className="font-semibold">{t('sample.lead.name')}</span> {t('sample.lead.what')}
              </p>
              <p className="mt-0.5 text-sm text-muted">{t(mine ? 'sample.lead.viaYours' : 'sample.lead.via')}</p>
            </div>
          </div>
        </motion.div>
      </div>
    </figure>
  );
}

/** The printed card a tap opens the phone's from. */
export function ChipCard({ name, title }: { name: string; title: string }) {
  return (
    <div className="flex aspect-[1.586] w-full flex-col justify-between rounded-[18px] bg-[#14171c] p-4 text-white ring-1 ring-white/10 dark:bg-[#2b2e35]">
      <div className="flex items-center justify-between gap-2.5">
        <VMark size={24} />
        <Contactless size={20} className="text-white/70" />
      </div>
      <div>
        <p className="truncate text-lg font-semibold leading-tight">{name}</p>
        <p className="mt-0.5 truncate text-sm text-white/70">{title}</p>
      </div>
    </div>
  );
}
