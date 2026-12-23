'use client';

import { useTranslation } from 'react-i18next';
import { Toggle } from '@/components/ui/Toggle';
import { shade } from '@/lib/color';
import { CARD_FONTS, COVER_STYLES, FONT_STACKS, LAYOUTS, LINK_STYLES, type CardFont, type CoverStyle, type Layout, type LinkStyle, type ThemeMode } from '@/lib/profile';

/** One choice among a few, each a small tile: what is chosen is ringed. */
function Choices<T extends string>({
  title,
  options,
  value,
  onPick,
  name,
  sample,
  testId,
  columns = 'grid-cols-3',
}: {
  title: string;
  options: readonly T[];
  value: T;
  onPick: (v: T) => void;
  name: (v: T) => string;
  sample?: (v: T) => React.ReactNode;
  testId?: string;
  columns?: string;
}) {
  return (
    <div role="radiogroup" aria-label={title}>
      <p className="mb-2 text-sm text-muted">{title}</p>
      <div className={`grid gap-2 ${columns}`}>
        {options.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onPick(v)}
            data-testid={testId ? `${testId}-${v}` : undefined}
            className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1.5 rounded-[14px] px-2 py-2.5 text-center transition-shadow ${
              value === v ? 'bg-surface shadow-[inset_0_0_0_2px_hsl(var(--v-fg))]' : 'bg-elevated hover:bg-line'
            }`}
          >
            {sample?.(v)}
            <span className="max-w-full truncate text-sm text-ink">{name(v)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The finer choices about how the card looks, for whoever wants them: each
 * already has one that suits most cards.
 */
export function LookOptions({
  accent,
  hasPhoto,
  mode,
  onMode,
  font,
  onFont,
  cover,
  onCover,
  layout,
  onLayout,
  linkStyle,
  onLinkStyle,
  lang,
  onLang,
  brand,
  onBrand,
}: {
  accent: string;
  hasPhoto: boolean;
  mode: ThemeMode;
  onMode: (v: ThemeMode) => void;
  font: CardFont;
  onFont: (v: CardFont) => void;
  cover: CoverStyle;
  onCover: (v: CoverStyle) => void;
  layout: Layout;
  onLayout: (v: Layout) => void;
  linkStyle: LinkStyle;
  onLinkStyle: (v: LinkStyle) => void;
  lang: 'en' | 'ar';
  onLang: (v: 'en' | 'ar') => void;
  /** The workspace's name and logo; null where the workspace is a person's own and has neither. */
  brand: boolean | null;
  onBrand: () => void;
}) {
  const { t } = useTranslation('cardEditor');
  return (
    <div className="space-y-6">
      <div>
        <Choices title={t('design.themeMode')} options={['light', 'dark', 'auto'] as const} value={mode} onPick={onMode} name={(m) => t(`design.${m}Mode`)} />
        {mode === 'auto' && <p className="mt-2 text-xs text-muted">{t('design.autoHint')}</p>}
      </div>
      <Choices
        title={t('designTab.font')}
        options={CARD_FONTS}
        value={font}
        onPick={onFont}
        testId="font"
        columns="grid-cols-2"
        name={(f) => t(`designTab.fonts.${f}.label`)}
        sample={(f) => (
          <span className="text-xl leading-tight text-ink" style={{ fontFamily: FONT_STACKS[f] }}>
            Aa أب
          </span>
        )}
      />
      {!hasPhoto && (
        <Choices
          title={t('lookPart.pattern')}
          options={COVER_STYLES}
          value={cover}
          onPick={onCover}
          columns="grid-cols-4"
          name={(c) => t(`design.covers.${c}`)}
          sample={(c) => <CoverSwatch type={c} accent={accent} />}
        />
      )}
      <Choices title={t('links.display.title')} options={LINK_STYLES} value={linkStyle} onPick={onLinkStyle} name={(s) => t(`links.display.${s}.label`)} />
      <Choices
        title={t('design.layout')}
        options={LAYOUTS}
        value={layout}
        onPick={onLayout}
        columns="grid-cols-2"
        name={(l) => t(`design.layouts.${l}.label`)}
        sample={(l) => (
          <span className="w-full">
            <LayoutSketch layout={l} accent={accent} />
          </span>
        )}
      />
      <Choices title={t('design.cardLanguage')} options={['ar', 'en'] as const} value={lang} onPick={onLang} columns="grid-cols-2" name={(l) => (l === 'ar' ? 'العربية' : 'English')} />
      {brand !== null && (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-md font-medium text-ink">{t('design.brand.title')}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted">{t('design.brand.hint')}</p>
          </div>
          <Toggle on={brand} onChange={onBrand} label={t('design.brand.title')} />
        </div>
      )}
    </div>
  );
}

/** A cover pattern in small, as the card draws it (see CoverFill). */
function CoverSwatch({ type, accent }: { type: CoverStyle; accent: string }) {
  const background =
    type === 'mesh'
      ? `radial-gradient(60% 90% at 12% 10%, ${shade(accent, 45)}, transparent 70%), radial-gradient(70% 100% at 95% 100%, ${shade(accent, -45)}, transparent 70%), ${accent}`
      : type === 'lines'
        ? `repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0 1px, transparent 1px 6px), ${accent}`
        : type === 'constellation'
          ? `radial-gradient(80% 120% at 85% 0%, ${accent}66, transparent 70%), #0b0b0e`
          : accent;
  return <span aria-hidden className="block h-9 w-full rounded-[9px]" style={{ background }} />;
}

const SKETCH_COLORS = ['#1877F2', '#E1306C', '#0A66C2', '#25D366'];
/** A layout in small: where the photo, the name and the logos go. */
function LayoutSketch({ layout, accent }: { layout: Layout; accent: string }) {
  const bar = (w: string, strong = false) => <span className={`block h-1.5 rounded-full ${strong ? 'bg-ink/60' : 'bg-ink/15'}`} style={{ width: w }} />;
  const buttons = (
    <span className="mt-2 grid grid-cols-2 gap-1">
      <span className="h-2.5 rounded-[3px]" style={{ background: accent }} />
      <span className="h-2.5 rounded-[3px] ring-1 ring-inset ring-ink/15" />
    </span>
  );
  const photo = (size: number, extra = '') => (
    <span className={`block shrink-0 rounded-full ring-2 ring-surface ${extra}`} style={{ width: size, height: size, background: shade(accent, -30) }} />
  );
  return (
    <span className="block h-[104px] overflow-hidden rounded-lg bg-surface ring-1 ring-inset ring-line" aria-hidden>
      {layout === 'classic' && (
        <>
          <span className="flex h-[52px] flex-col justify-between rounded-b-lg p-2" style={{ background: accent }}>
            <span className="block h-3.5 w-3.5 rounded-[4px] bg-white/90" />
            <span className="block space-y-1">
              <span className="block h-1.5 w-[60%] rounded-full bg-white/90" />
              <span className="block h-1 w-[40%] rounded-full bg-white/60" />
            </span>
          </span>
          <span className="block px-2">
            <span className="mt-2 grid grid-cols-4 gap-1">
              {SKETCH_COLORS.map((c) => (
                <span key={c} className="mx-auto h-3.5 w-3.5 rounded-[4px]" style={{ background: c }} />
              ))}
            </span>
            {buttons}
          </span>
        </>
      )}
      {layout === 'centered' && (
        <>
          <span className="block h-7" style={{ background: accent }} />
          <span className="flex flex-col items-center px-2">
            {photo(22, '-mt-3')}
            <span className="mt-1.5 flex w-full flex-col items-center space-y-1">{bar('55%', true)}{bar('35%')}</span>
            <span className="w-full">{buttons}</span>
          </span>
        </>
      )}
      {layout === 'spotlight' && (
        <>
          <span className="relative block h-[62px]" style={{ background: `linear-gradient(180deg, ${shade(accent, 20)}, ${shade(accent, -60)})` }}>
            <span className="absolute bottom-1.5 start-2 block w-[70%] space-y-1">
              <span className="block h-1.5 w-[70%] rounded-full bg-white/90" />
              <span className="block h-1.5 w-[45%] rounded-full bg-white/50" />
            </span>
          </span>
          <span className="block px-2">{buttons}</span>
        </>
      )}
      {layout === 'minimal' && (
        <span className="block px-2 pt-2">
          <span className="flex items-center justify-between">
            <span className="block h-1.5 w-8 rounded-full bg-ink/15" />
            <span className="block h-2.5 w-2.5 rounded-full ring-1 ring-inset ring-ink/20" />
          </span>
          <span className="mt-2.5 flex items-center gap-1.5">
            <span className="block h-5 w-5 shrink-0 rounded-[6px]" style={{ background: shade(accent, -30) }} />
            <span className="block flex-1 space-y-1">{bar('70%', true)}{bar('45%')}</span>
          </span>
          <span className="mt-2 block h-[2px] w-4 rounded-full" style={{ background: accent }} />
          {buttons}
        </span>
      )}
    </span>
  );
}
