'use client';

import { createContext, useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { uploadImage } from '@/lib/client';
import { Icon } from '@/components/Icon';
import { ImageCropper } from '@/components/ImageCropper';

const MAX_BYTES = 5 * 1024 * 1024; // keep in sync with the API limit
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/avif';

/** Where a chosen picture goes, and the address it then has: the server, unless there is no account yet (/start). */
export const PictureStore = createContext<(file: File) => Promise<string>>(uploadImage);

/**
 * Real image upload control: pick or drag a file, upload to the API, and emit
 * the returned public URL. Falls back to a manual URL field. `shape` controls
 * the preview aspect (round avatar vs. wide cover).
 */
export function ImageUpload({
  value,
  onChange,
  shape = 'wide',
  label,
  crop = false,
  onColors,
  trigger,
}: {
  value: string;
  onChange: (url: string) => void;
  shape?: 'circle' | 'wide';
  label?: string;
  /** Place and zoom the picture in its frame before it is uploaded. */
  crop?: boolean;
  /** The colours of a picture placed here (from the cropper). */
  onColors?: (colors: string[]) => void;
  /**
   * Draws its own control instead of the upload row, such as the picture
   * itself to tap; choosing, placing and uploading work as before.
   */
  trigger?: (o: { open: () => void; remove: () => void; busy: boolean }) => React.ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const store = useContext(PictureStore);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const [byLink, setByLink] = useState(false);
  // A picture waiting to be placed in its frame.
  const [placing, setPlacing] = useState<File | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError(t('upload.notImage'));
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t('upload.tooLarge'));
      return;
    }
    // A moving picture would stop moving once cut, so a GIF is kept as it is.
    if (crop && file.type !== 'image/gif') {
      setPlacing(file);
      return;
    }
    await upload(file);
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const url = await store(file);
      onChange(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('upload.failed'));
    } finally {
      setBusy(false);
    }
  }

  const cropper = (
    <ImageCropper
      file={placing}
      shape={shape}
      onCancel={() => setPlacing(null)}
      onDone={({ file, colors }) => {
        setPlacing(null);
        if (colors.length) onColors?.(colors);
        void upload(file);
      }}
    />
  );

  if (trigger) {
    return (
      <>
        {trigger({
          open: () => inputRef.current?.click(),
          remove: () => {
            onChange('');
            setError('');
          },
          busy,
        })}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          aria-label={label}
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {error && <p className="mt-1 text-base text-red-600 dark:text-red-400">{error}</p>}
        {cropper}
      </>
    );
  }

  // One compact row for both shapes: thumbnail, then the controls beside it.
  // Covers get a wide thumbnail, avatars a round one.
  const previewClass = shape === 'wide' ? 'h-14 w-24 rounded-[14px]' : 'h-14 w-14 rounded-full';

  return (
    <div className="space-y-2">
      {label && <p className="text-base text-muted">{label}</p>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`flex items-center gap-3 rounded-[10px] p-2.5 transition-colors bg-elevated ${
          drag ? 'border-accent bg-accent/5' : 'border-line'
        }`}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className={`${previewClass} shrink-0 object-cover ring-1 ring-line`} />
        ) : (
          <div className={`${previewClass} flex shrink-0 items-center justify-center bg-elevated text-muted`}>
            <Icon name="image" size={18} />
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="v-btn v-btn-ghost !h-11 !px-2.5 !text-base disabled:opacity-60 sm:!h-11"
            >
              {busy ? (
                <>
                  <Icon name="loader" size={16} className="animate-spin" /> {t('upload.uploading')}
                </>
              ) : (
                <>
                  <Icon name="upload" size={16} /> {value ? t('upload.replace') : t('upload.action')}
                </>
              )}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setError('');
                }}
                disabled={busy}
                className="v-btn v-btn-ghost !h-11 !px-2.5 !text-base text-muted hover:!text-red-600 disabled:opacity-60 sm:!h-11"
              >
                <Icon name="trash" size={16} /> {t('upload.remove')}
              </button>
            )}
          </div>
          <p className="text-sm leading-snug text-muted">{t('upload.hint')}</p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {byLink ? (
        <input
          dir="ltr"
          className="v-field rtl:text-right"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t('upload.urlPlaceholder')}
          aria-label={t('upload.useLink')}
          autoFocus
        />
      ) : (
        <button type="button" onClick={() => setByLink(true)} className="min-h-11 text-base font-medium text-accent hover:underline sm:min-h-0">
          {t('upload.useLink')}
        </button>
      )}

      {error && <p className="text-base text-red-600 dark:text-red-400">{error}</p>}

      {cropper}
    </div>
  );
}
