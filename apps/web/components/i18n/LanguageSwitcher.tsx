'use client';

import { useTranslation } from 'react-i18next';
import { useLocale } from './LanguageProvider';
import { LOCALES, LOCALE_LABELS } from '@/lib/i18n/config';
import { Icon } from '@/components/Icon';

/**
 * Global language switcher. Switching applies instantly (no reload, no logout,
 * route + form state preserved). Two variants: a compact toggle for headers and
 * a labelled segmented control for settings.
 */
export function LanguageSwitcher({ variant = 'toggle' }: { variant?: 'toggle' | 'segmented' }) {
  const { locale, setLocale, toggleLocale } = useLocale();
  const { t } = useTranslation('common');

  if (variant === 'segmented') {
    return (
      <div
        role="radiogroup"
        aria-label={t('language')}
        className="inline-flex rounded-[20px] border border-line bg-canvas/40 p-1"
      >
        {LOCALES.map((code) => (
          <button
            key={code}
            role="radio"
            aria-checked={locale === code}
            onClick={() => setLocale(code)}
            className={`rounded-[14px] px-4 py-1.5 text-md font-bold transition-colors ${
              locale === code ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            {LOCALE_LABELS[code]}
          </button>
        ))}
      </div>
    );
  }

  return (
    <button
      onClick={toggleLocale}
      title={t('toggleLanguage')}
      aria-label={t('toggleLanguage')}
      className="flex h-11 items-center gap-1.5 rounded-[14px] border border-line bg-surface px-2.5 text-base font-bold text-muted transition-colors hover:text-ink md:h-9"
    >
      <Icon name="globe" size={17} />
      {LOCALE_LABELS[locale === 'ar' ? 'en' : 'ar']}
    </button>
  );
}
