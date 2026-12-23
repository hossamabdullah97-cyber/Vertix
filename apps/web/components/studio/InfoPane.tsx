'use client';

import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import { SecondLanguage, type AltIdentity } from '@/components/cards/SecondLanguage';
import { Field, Fold } from './parts';

type Vcard = Record<string, string>;

/**
 * Who the card is for: the photo or logo, the name and work, the number and
 * email people save, and a few lines about them. The rest (a line on the
 * cover, languages, the second language) is folded under them.
 */
export function InfoPane({
  vcard,
  onChange,
  about,
  onAbout,
  onAboutDone,
  onColors,
  say,
  bind,
  onNumber,
  lang,
}: {
  vcard: Vcard;
  onChange: (next: Vcard) => void;
  about: string;
  onAbout: (text: string) => void;
  /** The About left: saved to the card. */
  onAboutDone: () => void;
  onColors: (colors: string[]) => void;
  /** What is wrong with the number or email, once it is left. */
  say: (key: 'phone' | 'email') => string | null;
  bind: (key: 'phone' | 'email', errorId: string) => Record<string, unknown>;
  /** The number or email changed, from one value to another: the apps holding it follow. */
  onNumber: (key: 'phone' | 'email', from: string, to: string) => void;
  /** The card's own language. */
  lang: 'en' | 'ar';
}) {
  const { t } = useTranslation('cardEditor');
  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...vcard, [key]: e.target.value });
  // What the number was when it was tapped, to know which apps carry it.
  const before = useRef({ phone: '', email: '' });
  const contact = (key: 'phone' | 'email') => {
    const errorId = `studio-${key}-err`;
    const { onBlur, ...checks } = bind(key, errorId) as { onBlur?: () => void };
    return (
      <Field label={t(key === 'phone' ? 'infoPart.mobile' : 'profile.email')} error={say(key)} errorId={errorId}>
        <input
          id={`info-${key}`}
          dir="ltr"
          {...checks}
          onFocus={() => (before.current[key] = vcard[key] ?? '')}
          onBlur={() => {
            onBlur?.();
            const [from, to] = [before.current[key].trim(), (vcard[key] ?? '').trim()];
            if (from && to && from !== to) onNumber(key, from, to);
          }}
          className="v-field tabular rtl:text-right"
          value={vcard[key] ?? ''}
          onChange={set(key)}
          placeholder={t(key === 'phone' ? 'infoPart.mobilePlaceholder' : 'profile.emailPlaceholder')}
          inputMode={key === 'phone' ? 'tel' : 'email'}
          autoComplete={key === 'phone' ? 'tel' : 'email'}
          autoCapitalize="off"
          spellCheck={false}
        />
      </Field>
    );
  };

  return (
    <div className="space-y-4">
      <ImageUpload
        label={t('profile.avatarLabel')}
        shape="circle"
        crop
        onColors={onColors}
        value={vcard.avatar ?? ''}
        onChange={(url) => onChange({ ...vcard, avatar: url })}
        trigger={({ open, remove, busy }) => (
          <div className="flex items-center gap-3.5">
            <button type="button" onClick={open} aria-label={t('phoneFace.changePhoto')} data-testid="face-photo" className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[20px] bg-elevated text-ink transition-colors hover:bg-line">
              {vcard.avatar && !busy ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vcard.avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                <Icon name={busy ? 'loader' : 'camera'} size={24} className={busy ? 'animate-spin' : undefined} />
              )}
            </button>
            <div className="min-w-0">
              <p className="text-md font-medium text-ink">{t('infoPart.photo')}</p>
              <div className="mt-0.5 flex gap-4 text-sm">
                <button type="button" onClick={open} className="v-hit font-medium text-accent">
                  {busy ? t('upload.uploading') : t(vcard.avatar ? 'upload.replace' : 'infoPart.choose')}
                </button>
                {vcard.avatar && (
                  <button type="button" onClick={remove} aria-label={t('phoneFace.removePhoto')} className="v-hit text-muted">
                    {t('upload.remove')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      />

      <Field label={t('profile.fullName')}>
        <input id="info-fullName" className="v-field" value={vcard.fullName ?? ''} onChange={set('fullName')} placeholder={t('profile.fullNamePlaceholder')} autoComplete="name" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-2.5">
        <Field label={t('profile.jobTitle')}>
          <input className="v-field" value={vcard.title ?? ''} onChange={set('title')} placeholder={t('profile.jobTitlePlaceholder')} autoComplete="organization-title" />
        </Field>
        <Field label={t('profile.company')}>
          <input className="v-field" value={vcard.company ?? ''} onChange={set('company')} placeholder={t('profile.companyPlaceholder')} autoComplete="organization" />
        </Field>
      </div>
      <Field label={t('profileTab.about')}>
        <textarea
          id="info-about"
          className="v-field min-h-28"
          value={about}
          onChange={(e) => onAbout(e.target.value)}
          onBlur={onAboutDone}
          placeholder={t('sections.bioPlaceholder')}
          maxLength={1000}
        />
      </Field>
      <Field label={t('profile.location')}>
        <input id="info-location" className="v-field" value={vcard.location ?? ''} onChange={set('location')} placeholder={t('profile.locationPlaceholder')} autoComplete="address-level2" />
      </Field>

      <Fold id="info-more" title={t('infoPart.more')} hint={t('infoPart.moreHint')} testId="info-more">
        <div className="space-y-4">
          <p className="text-sm text-muted">{t('infoPart.savedContact')}</p>
          {contact('phone')}
          {contact('email')}
          <Field label={t('profile.greeting')}>
            <input className="v-field" value={vcard.greeting ?? ''} onChange={set('greeting')} placeholder={t('profile.greetingPlaceholder')} maxLength={60} />
          </Field>
          <Field label={t('profile.languages')}>
            <input className="v-field" value={vcard.languages ?? ''} onChange={set('languages')} placeholder={t('profile.languagesPlaceholder')} />
          </Field>
          <Field label={t('profile.responseTime')}>
            <input className="v-field" value={vcard.responseTime ?? ''} onChange={set('responseTime')} placeholder={t('profile.responseTimePlaceholder')} />
          </Field>
          <SecondLanguage
            primary={lang}
            value={(vcard as unknown as { alt?: AltIdentity }).alt}
            onChange={(alt) => {
              const next = { ...vcard } as Record<string, unknown>;
              if (alt) next.alt = alt;
              else delete next.alt;
              onChange(next as Vcard);
            }}
          />
        </div>
      </Fold>
    </div>
  );
}
