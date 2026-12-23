'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import type { Section } from '@/lib/client';
import { Field, RowButton } from './parts';

/** One certificate, licence or award in a Certifications block. */
type Credential = { id: string; name: string; issuer: string; year: string };
const newId = () => Math.random().toString(36).slice(2, 10);

/** What one block of the card's content holds, by its kind; each field is saved as it is left. */
export function SectionEditor({ section: s, onPatch }: { section: Section; onPatch: (key: string, value: unknown) => void }) {
  const { t } = useTranslation('cardEditor');
  const patchSection = (_: Section, key: string, value: unknown) => {
    if ((s.content[key] ?? '') !== value) onPatch(key, value);
  };
  const editor = s.type === 'BIO' ? (
  <Field label={t('sections.bioTitle')}>
    <textarea
      className="v-field min-h-24"
      aria-label={t('sections.bioTitle')}
      defaultValue={(s.content.body as string) ?? ''}
      onBlur={(e) => patchSection(s, 'body', e.target.value)}
      placeholder={t('sections.bioPlaceholder')}
    />
  </Field>
) : s.type === 'VIDEO' ? (
  <>
    <p className="text-xs text-muted">{t('sections.videoHelp')}</p>
    <Field label={t('sections.videoUrl')}>
      <input
        dir="ltr"
        className="v-field rtl:text-right"
        defaultValue={(s.content.videoUrl as string) ?? ''}
        onBlur={(e) => patchSection(s, 'videoUrl', e.target.value)}
        placeholder={t('sections.videoPlaceholder')}
      />
    </Field>
    <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
      <input
        className="v-field"
        defaultValue={(s.content.title as string) ?? ''}
        onBlur={(e) => patchSection(s, 'title', e.target.value)}
        placeholder={t('sections.videoTitlePlaceholder')}
      />
    </Field>
    {(s.content.videoUrl as string) &&
      (() => {
        const raw = s.content.videoUrl as string;
        const ytMatch = raw.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
        const vimeoMatch = raw.match(/vimeo\.com\/(\d+)/);
        const embedUrl = ytMatch
          ? `https://www.youtube.com/embed/${ytMatch[1]}`
          : vimeoMatch
            ? `https://player.vimeo.com/video/${vimeoMatch[1]}`
            : null;
        return embedUrl ? (
          <div className="aspect-video overflow-hidden rounded-lg ring-1 ring-line">
            <iframe
              src={embedUrl}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="text-xs text-amber-700 dark:text-amber-400">{t('sections.videoInvalid')}</p>
        );
      })()}
  </>
) : s.type === 'PORTFOLIO' ? (
  <>
    <Field label={t('sections.galleryTitle')} hint={t('sections.optional')}>
      <input
        className="v-field"
        defaultValue={(s.content.title as string) ?? ''}
        onBlur={(e) => patchSection(s, 'title', e.target.value)}
        placeholder={t('sections.galleryTitlePlaceholder')}
      />
    </Field>
    <div>
      <p className="mb-2 text-xs text-muted">{t('sections.galleryImages')}</p>
      {Array.isArray(s.content.images) && (s.content.images as string[]).length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(s.content.images as string[]).map((imgUrl, imgIdx) => (
            <div key={imgIdx} className="group relative aspect-square overflow-hidden rounded-lg ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgUrl} alt="" className="h-full w-full object-cover" />
              <button
                onClick={() => {
                  const images = [...(s.content.images as string[])];
                  images.splice(imgIdx, 1);
                  patchSection(s, 'images', images);
                }}
                aria-label={t('upload.remove')}
                className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
              >
                <Icon name="x" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <ImageUpload
        value=""
        shape="wide"
        label={t('sections.addGalleryImage')}
        onChange={(url) => {
          if (!url) return;
          const images = Array.isArray(s.content.images) ? [...(s.content.images as string[])] : [];
          images.push(url);
          patchSection(s, 'images', images);
        }}
      />
    </div>
  </>
) : s.type === 'CREDENTIALS' ? (
  (() => {
    const items = (Array.isArray(s.content.items) ? s.content.items : []) as Credential[];
    const save = (next: Credential[]) => patchSection(s, 'items', next);
    const edit = (item: Credential, key: keyof Credential, value: string) => {
      if ((item[key] ?? '') === value) return;
      save(items.map((x) => (x.id === item.id ? { ...x, [key]: value } : x)));
    };
    return (
      <>
        <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
          <input className="v-field" defaultValue={(s.content.title as string) ?? ''} onBlur={(e) => patchSection(s, 'title', e.target.value)} placeholder={t('sections.credentials.titlePlaceholder')} />
        </Field>
        {items.map((item) => (
          <div key={item.id} className="grid gap-2 rounded-lg p-3 bg-elevated/60 ring-1 ring-inset ring-line sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_88px_auto] sm:items-end">
            <Field label={t('sections.credentials.name')}>
              <input className="v-field" defaultValue={item.name} onBlur={(e) => edit(item, 'name', e.target.value.trim())} placeholder={t('sections.credentials.namePlaceholder')} />
            </Field>
            <Field label={t('sections.credentials.issuer')}>
              <input className="v-field" defaultValue={item.issuer} onBlur={(e) => edit(item, 'issuer', e.target.value.trim())} placeholder={t('sections.credentials.issuerPlaceholder')} />
            </Field>
            <Field label={t('sections.credentials.year')}>
              <input className="v-field tabular" inputMode="numeric" maxLength={4} defaultValue={item.year} onBlur={(e) => edit(item, 'year', e.target.value.trim())} placeholder="2024" />
            </Field>
            <RowButton label={t('sections.credentials.remove')} danger onClick={() => save(items.filter((x) => x.id !== item.id))}>
              <Icon name="trash" size={14} />
            </RowButton>
          </div>
        ))}
        <button
          type="button"
          onClick={() => save([...items, { id: newId(), name: '', issuer: '', year: '' }])}
          className="flex min-h-11 w-fit items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink ring-1 ring-inset ring-line transition-colors hover:bg-elevated sm:min-h-9"
        >
          <Icon name="plus" size={14} /> {t('sections.credentials.add')}
        </button>
      </>
    );
  })()
) : s.type === 'CLIENTS' ? (
  <>
    <Field label={t('sections.sectionTitle')} hint={t('sections.optional')}>
      <input className="v-field" defaultValue={(s.content.title as string) ?? ''} onBlur={(e) => patchSection(s, 'title', e.target.value)} placeholder={t('sections.clients.titlePlaceholder')} />
    </Field>
    <div>
      <p className="mb-2 text-xs text-muted">{t('sections.clients.help')}</p>
      {Array.isArray(s.content.logos) && (s.content.logos as string[]).length > 0 && (
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {(s.content.logos as string[]).map((logo, li) => (
            <div key={`${logo}-${li}`} className="group relative flex aspect-[3/2] items-center justify-center overflow-hidden rounded-lg bg-white p-3 ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
              <button
                onClick={() => patchSection(s, 'logos', (s.content.logos as string[]).filter((_, x) => x !== li))}
                aria-label={t('upload.remove')}
                className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
              >
                <Icon name="x" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <ImageUpload
        value=""
        shape="wide"
        label={t('sections.clients.add')}
        onChange={(url) => {
          if (!url) return;
          patchSection(s, 'logos', [...(Array.isArray(s.content.logos) ? (s.content.logos as string[]) : []), url]);
        }}
      />
    </div>
  </>
) : s.type === 'BOOKING' ? (
  <>
    <p className="text-xs text-muted">{t('sections.bookingHelp')}</p>
    <Field label={t('links.bookingUrl')}>
      <input
        dir="ltr"
        className="v-field rtl:text-right"
        defaultValue={(s.content.bookingUrl as string) ?? ''}
        onBlur={(e) => patchSection(s, 'bookingUrl', e.target.value)}
        placeholder={t('links.bookingPlaceholder')}
      />
    </Field>
    <Field label={t('links.buttonLabel')} hint={t('sections.optional')}>
      <input
        className="v-field"
        defaultValue={(s.content.buttonLabel as string) ?? ''}
        onBlur={(e) => patchSection(s, 'buttonLabel', e.target.value)}
        placeholder={t('sections.bookingPlaceholder')}
      />
    </Field>
  </>
) : (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('sections.sectionHeading')}>
        <input
          className="v-field"
          defaultValue={(s.content.title as string) ?? ''}
          onBlur={(e) => patchSection(s, 'title', e.target.value)}
          placeholder={t('sections.servicesPlaceholder')}
        />
      </Field>
      <Field label={t('sections.subtitleField')}>
        <input
          className="v-field"
          defaultValue={(s.content.subtitle as string) ?? ''}
          onBlur={(e) => patchSection(s, 'subtitle', e.target.value)}
          placeholder={t('sections.offerPlaceholder')}
        />
      </Field>
    </div>
    <Field label={t('sections.bodyContent')}>
      <textarea
        className="v-field min-h-20"
        defaultValue={(s.content.body as string) ?? ''}
        onBlur={(e) => patchSection(s, 'body', e.target.value)}
        placeholder={t('sections.bodyPlaceholder')}
      />
    </Field>
  </>
);
  return <div className="grid gap-4">{editor}</div>;
}
