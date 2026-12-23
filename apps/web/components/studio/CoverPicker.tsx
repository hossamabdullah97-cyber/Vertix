'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl, sameColor } from '@/lib/covers';

/** Ten tiles, two rows: the upload, the owner's own photo when there is one, and ready ones. */
const TILES = 10;
/** On a phone, everything here is a row to swipe, so it all fits over the keyboard's half of the screen. */
const ROW = 'no-scrollbar grid grid-cols-9 items-center gap-2 max-lg:-mx-4 max-lg:flex max-lg:gap-2.5 max-lg:overflow-x-auto max-lg:px-4 max-lg:py-1.5 max-lg:[&>*]:w-11 max-lg:[&>*]:shrink-0';
const RING = 'shadow-[0_0_0_3px_hsl(var(--v-surface)),0_0_0_5px_hsl(var(--v-fg))]';

/**
 * The look of a card in one choice: a photo or a colour. A photo is the
 * owner's own or a ready one; the colour is the cover's when there is no
 * photo, and the card's main button either way.
 */
export function CoverPicker({
  photo,
  kept,
  own,
  onPhoto,
  accent,
  onAccent,
  offered = [],
  onColors,
}: {
  /** The photo on the cover; empty when it is a colour. */
  photo: string;
  /** The photo to go back to when "Photo" is chosen again. */
  kept: string;
  /** The owner's own last upload, offered beside the ready ones. */
  own: string;
  /** A photo's address, or empty for a colour. */
  onPhoto: (url: string) => void;
  accent: string;
  onAccent: (hex: string) => void;
  /** Colours found in the owner's photos and logo. */
  offered?: string[];
  onColors?: (colors: string[]) => void;
}) {
  const { t } = useTranslation('cardEditor');
  // Choosing "Photo" with none yet opens the choice; the card changes with the photo.
  const [picking, setPicking] = useState(false);
  const isPhoto = !!photo || picking;
  const mine = [photo, own].find((url) => url && !readyCoverOf(url)) ?? '';
  const current = readyCoverOf(photo);
  const room = TILES - 1 - (mine ? 1 : 0);
  let ready = READY_COVERS.slice(0, room);
  if (current && !ready.includes(current)) ready = [...ready.slice(0, room - 1), current];

  const colors = [...CARD_COLORS] as string[];
  const extra = offered.filter((c) => !colors.some((x) => sameColor(x, c))).slice(0, 5);
  const custom = ![...colors, ...extra].some((c) => sameColor(c, accent));

  const swatch = (c: string) => (
    <button
      key={c}
      type="button"
      onClick={() => onAccent(c)}
      aria-label={c}
      aria-pressed={sameColor(accent, c)}
      className={`aspect-square w-full max-w-11 justify-self-center rounded-[12px] ring-1 ring-inset ring-black/10 transition-shadow ${sameColor(accent, c) ? RING : ''}`}
      style={{ background: c }}
    />
  );

  return (
    <div className="space-y-5" data-testid="cover-picker">
      <div role="radiogroup" aria-label={t('coverPart.kind')} className="grid grid-cols-2 rounded-[16px] bg-elevated p-1">
        {([true, false] as const).map((p) => (
          <button
            key={String(p)}
            type="button"
            role="radio"
            aria-checked={isPhoto === p}
            data-testid={p ? 'cover-photo' : 'cover-colour'}
            onClick={() => {
              setPicking(p && !kept);
              if (p !== !!photo) onPhoto(p ? kept : '');
            }}
            className={`h-11 rounded-[13px] text-md transition-colors ${isPhoto === p ? 'bg-surface font-semibold text-ink shadow-[0_1px_4px_rgb(0_0_0/0.13)]' : 'text-muted hover:text-ink'}`}
          >
            {t(p ? 'coverPart.photo' : 'coverPart.colour')}
          </button>
        ))}
      </div>

      {isPhoto && (
        <div className="no-scrollbar grid grid-cols-5 gap-2.5 max-lg:-mx-4 max-lg:flex max-lg:overflow-x-auto max-lg:px-4 max-lg:py-1.5 max-lg:[&>*]:w-[68px] max-lg:[&>*]:shrink-0">
          <ImageUpload
            label={t('profile.coverLabel')}
            shape="wide"
            crop
            onColors={onColors}
            value={photo}
            onChange={onPhoto}
            trigger={({ open, busy }) => (
              <button
                type="button"
                onClick={open}
                aria-label={t('coverPart.upload')}
                title={t('coverPart.upload')}
                data-testid="cover-upload"
                className="flex aspect-square items-center justify-center rounded-[15px] bg-elevated text-ink transition-colors hover:bg-line"
              >
                <Icon name={busy ? 'loader' : 'camera'} size={22} className={busy ? 'animate-spin' : undefined} />
              </button>
            )}
          />
          {mine && <PhotoTile url={mine} thumb={mine} label={t('coverPart.mine')} on={photo === mine} onPick={onPhoto} />}
          {ready.map((key) => (
            <PhotoTile key={key} url={readyCoverUrl(key)} thumb={readyCoverThumb(key)} label={t(`coverPart.ready.${key}`)} on={current === key} onPick={onPhoto} testId={`cover-${key}`} />
          ))}
        </div>
      )}

      <div>
        <p className="mb-2.5 text-sm text-muted">{t(isPhoto ? 'coverPart.buttonColour' : 'coverPart.cardColour')}</p>
        <div className={ROW} data-testid="cover-colours">
          {colors.map(swatch)}
          <label
            title={t('coverPart.otherColour')}
            className={`relative flex aspect-square w-full max-w-11 cursor-pointer items-center justify-center justify-self-center overflow-hidden rounded-[12px] bg-elevated text-muted focus-within:ring-2 focus-within:ring-accent ${custom ? RING : ''}`}
            style={custom ? { background: accent } : undefined}
          >
            {!custom && <Icon name="plus" size={16} />}
            <input
              type="color"
              aria-label={t('coverPart.otherColour')}
              value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : CARD_COLORS[4].toLowerCase()}
              onChange={(e) => onAccent(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        </div>
        {extra.length > 0 && (
          <>
            <p className="mb-2.5 mt-4 text-sm text-muted">{t('designTab.fromPhotos')}</p>
            <div className={ROW} data-testid="photo-colors">
              {extra.map(swatch)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PhotoTile({ url, thumb, label, on, onPick, testId }: { url: string; thumb: string; label: string; on: boolean; onPick: (url: string) => void; testId?: string }) {
  // In a row that is swiped, the one in use is in sight as it opens.
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    const row = el?.parentElement;
    if (on && el && row && row.scrollWidth > row.clientWidth) row.scrollLeft += el.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - el.clientWidth) / 2;
    // Only as it opens; a tap leaves the row where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => onPick(url)}
      aria-label={label}
      title={label}
      aria-pressed={on}
      data-testid={testId}
      className={`aspect-square rounded-[15px] bg-elevated bg-cover bg-center transition-shadow ${on ? RING : ''}`}
      style={{ backgroundImage: `url(${JSON.stringify(thumb)})` }}
    />
  );
}
