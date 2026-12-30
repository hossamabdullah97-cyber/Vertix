'use client';

import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { Toggle } from '@/components/ui/Toggle';
import { uploadImage, uploadPdf } from '@/lib/client';
import { embedOf } from '@/lib/profile';
import { MAX_PICTURE, shrinkPicture } from '@/lib/shrink';
import { bookLabel, CURRENCIES, currencySign, daysOf, imagesOf, isOver, itemsOf, parseMenu, safeHref, textOf, withItems, WEEK, type Day, type Item, type Lang, type Trade, type WorkKind } from '@/lib/work';

type Content = Record<string, unknown>;
interface FormProps {
  kind: WorkKind;
  content: Content;
  /** A change, or how to make one from what is held by then: a photo lands long after it was chosen. */
  onChange: (next: Content | ((held: Content) => Content)) => void;
  trade: Trade | null;
  /** The card's language: what is suggested for it is written in it. */
  lang: Lang;
  /** Something typed and not added yet, taken in when the page is saved. */
  pending?: { current: (() => void) | null };
}

const newId = () => Math.random().toString(36).slice(2, 10);
const MAX_PDF = 5 * 1024 * 1024;

type FieldType = 'text' | 'area' | 'url' | 'phone' | 'date' | 'year' | 'image' | 'pdf';
type FieldKey = 'name' | 'text' | 'url' | 'image' | 'before' | 'after' | 'label' | 'address' | 'phone' | 'map' | 'role' | 'until' | 'issuer' | 'year' | 'question' | 'answer';
/** What one entry of each kind asks for, in order. */
const FIELDS: Partial<Record<WorkKind, [FieldKey, FieldType][]>> = {
  PROJECTS: [['image', 'image'], ['name', 'text'], ['text', 'area'], ['url', 'url']],
  VIDEO: [['url', 'url'], ['name', 'text']],
  FILE: [['url', 'pdf'], ['name', 'text']],
  OFFERS: [['name', 'text'], ['text', 'area'], ['until', 'date']],
  BRANCHES: [['name', 'text'], ['address', 'text'], ['phone', 'phone'], ['map', 'url']],
  BOOKING: [['label', 'text'], ['url', 'url']],
  REVIEWS: [['text', 'area'], ['name', 'text']],
  BEFORE_AFTER: [['before', 'image'], ['after', 'image'], ['name', 'text']],
  TEAM: [['image', 'image'], ['name', 'text'], ['role', 'text']],
  CREDENTIALS: [['name', 'text'], ['issuer', 'text'], ['year', 'year']],
  FAQ: [['question', 'text'], ['answer', 'area']],
};

/** What a section holds, asked for in its own place; every change goes straight to the card. */
export function WorkForm(props: FormProps) {
  const { kind, content, onChange } = props;
  const { t } = useTranslation('cardEditor');
  if (kind === 'PORTFOLIO' || kind === 'CLIENTS') return <Pictures {...props} />;
  if (kind === 'HOURS') return <Week {...props} />;
  if (kind === 'MENU') return <MenuForm {...props} />;
  if (kind === 'SOCIAL')
    return (
      <div className="space-y-2.5">
        <input className="v-field" aria-label={t('sections.sectionHeading')} placeholder={t('sections.sectionHeading')} value={textRaw(content.title)} onChange={(e) => onChange({ ...content, title: e.target.value })} />
        <textarea className="v-field min-h-32" aria-label={t('sections.bodyContent')} placeholder={t('sections.bodyPlaceholder')} value={textRaw(content.body)} onChange={(e) => onChange({ ...content, body: e.target.value })} />
      </div>
    );
  return <Entries {...props} fields={FIELDS[kind]!} />;
}

/** As typed, spaces and all. */
const textRaw = (v: unknown) => (typeof v === 'string' ? v : '');

function Entries({ kind, content, onChange, trade, lang, fields }: FormProps & { fields: [FieldKey, FieldType][] }) {
  const { t } = useTranslation('cardEditor');
  const stored = itemsOf(kind, content);
  // An empty one is there to start on; a new booking button already says what it is for.
  const [blank] = useState<Item>(() => ({ id: newId(), ...(kind === 'BOOKING' ? { label: bookLabel(trade, lang) } : {}) }));
  const items = stored.length ? stored : [blank];
  const save = (next: Item[]) => onChange(withItems(kind, content, next));
  const set = (i: number, patch: Item) => {
    const id = items[i]!.id;
    onChange((held) => {
      const now = itemsOf(kind, held);
      return withItems(kind, held, (now.length ? now : [blank]).map((x, j) => ((id ? x.id === id : j === i) ? { ...x, ...patch } : x)));
    });
  };
  const pictures = fields.filter(([, type]) => type === 'image');
  const rest = fields.filter(([, type]) => type !== 'image');
  return (
    <div className="space-y-2.5">
      {items.map((x, i) => (
        <div key={x.id ?? i} className="rounded-[20px] border border-line p-3" data-testid="work-item">
          <div className="flex flex-wrap gap-2.5">
            {pictures.length > 0 && (
              <div className="flex gap-2.5">
                {pictures.map(([key]) => (
                  <PictureField key={key} label={t(`work.fields.${key as 'image'}`)} value={textOf(x[key])} onChange={(url) => set(i, { [key]: url })} />
                ))}
              </div>
            )}
            <div className="min-w-[170px] flex-1 space-y-2">
              {rest.map(([key, type]) => (
                <EntryField key={key} kind={kind} name={key} type={type} item={x} onChange={(patch) => set(i, patch)} />
              ))}
            </div>
          </div>
          {stored.length > 0 && (
            <button type="button" onClick={() => save(items.filter((_, j) => j !== i))} className="-mb-1.5 mt-1 min-h-11 px-1 text-sm font-medium text-red-700 dark:text-red-400">
              {t('work.remove')}
            </button>
          )}
        </div>
      ))}
      <button type="button" onClick={() => save([...items, { id: newId() }])} className="v-btn v-btn-ghost !h-12 w-full text-md" data-testid="work-more">
        <Icon name="plus" size={16} /> {t(`work.add.${kind as 'TEAM'}`)}
      </button>
    </div>
  );
}

function EntryField({ kind, name, type, item, onChange }: { kind: WorkKind; name: FieldKey; type: FieldType; item: Item; onChange: (patch: Item) => void }) {
  const { t } = useTranslation('cardEditor');
  const id = useId();
  const [left, setLeft] = useState(false);
  const value = textRaw(item[name]);
  const label = t([`work.fields.${kind}_${name}`, `work.fields.${name}`] as unknown as 'work.fields.name');
  if (type === 'pdf') return <PdfField item={item} onChange={onChange} />;
  if (type === 'area') return <textarea className="v-field min-h-[86px]" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange({ [name]: e.target.value })} />;
  if (type === 'date') {
    const over = isOver(value, new Date());
    return (
      <label className="block">
        <span className="flex items-center gap-3">
          <span className="shrink-0 text-sm text-muted">{label}</span>
          <input type="date" className="v-field min-w-0 flex-1" value={value} onChange={(e) => onChange({ [name]: e.target.value })} aria-describedby={over ? id : undefined} />
        </span>
        {over && (
          <span id={id} className="mt-1.5 block text-sm text-amber-700 dark:text-amber-400">
            {t('work.offerOver')}
          </span>
        )}
      </label>
    );
  }
  const link = type === 'url';
  const problem = left && value.trim() && link ? (!safeHref(value) ? t('work.badLink') : kind === 'VIDEO' && !embedOf(value) ? t('work.videoAsLink') : null) : null;
  return (
    <div>
      <input
        className={`v-field ${link || type === 'phone' ? 'rtl:text-right' : ''}`}
        dir={(link || type === 'phone') && value ? 'ltr' : undefined}
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => (onChange({ [name]: e.target.value }), setLeft(false))}
        onBlur={() => setLeft(true)}
        inputMode={link ? 'url' : type === 'phone' ? 'tel' : type === 'year' ? 'numeric' : undefined}
        autoCapitalize={link ? 'off' : undefined}
        spellCheck={link ? false : undefined}
        aria-describedby={problem ? id : undefined}
      />
      {problem && (
        <p id={id} className="mt-1.5 text-sm text-amber-700 dark:text-amber-400">
          {problem}
        </p>
      )}
    </div>
  );
}

/** One picture of an entry: tapped to choose it, or to change it. */
function PictureField({ label, value, onChange, size = 92 }: { label: string; value: string; onChange: (url: string) => void; size?: number }) {
  const { t } = useTranslation('cardEditor');
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const take = async (file?: File) => {
    if (!file) return;
    setProblem('');
    if (!file.type.startsWith('image/')) return setProblem(t('upload.notImage'));
    if (file.size > MAX_PICTURE) return setProblem(t('work.tooLarge'));
    setBusy(true);
    try {
      onChange(await uploadImage(await shrinkPicture(file)));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : t('upload.failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ width: size }}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={value ? t('work.changePicture', { name: label }) : label}
        className="flex w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-[15px] bg-elevated bg-cover bg-center text-sm text-muted hover:bg-line"
        style={{ height: size, backgroundImage: value && !busy ? `url(${JSON.stringify(value)})` : undefined }}
      >
        {(busy || !value) && <Icon name={busy ? 'loader' : 'camera'} size={size < 60 ? 17 : 20} className={busy ? 'animate-spin' : undefined} />}
        {!value && !busy && size > 60 && <span>{label}</span>}
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label={label} data-testid="work-picture" onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ''))} />
      {problem && <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{problem}</p>}
    </div>
  );
}

function PdfField({ item, onChange }: { item: Item; onChange: (patch: Item) => void }) {
  const { t } = useTranslation('cardEditor');
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const url = textOf(item.url);
  const own = /\/uploads\//.test(url);
  const take = async (file?: File) => {
    if (!file) return;
    setProblem('');
    if (file.type && file.type !== 'application/pdf') return setProblem(t('work.notPdf'));
    if (file.size > MAX_PDF) return setProblem(t('work.pdfTooLarge'));
    setBusy(true);
    try {
      const at = await uploadPdf(file);
      onChange({ url: at, file: file.name, ...(textOf(item.name) ? {} : { name: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').slice(0, 80) }) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : t('upload.failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex w-full items-center gap-3 rounded-[15px] bg-elevated p-2.5 text-start hover:bg-line">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[13px] bg-surface text-ink">
          <Icon name={busy ? 'loader' : 'file-text'} size={20} className={busy ? 'animate-spin' : undefined} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-md font-medium text-ink">{busy ? t('upload.uploading') : own ? textOf(item.file) || t('work.changePdf') : t('work.choosePdf')}</span>
          <span className="block text-sm text-muted">{t('work.pdfHint')}</span>
        </span>
      </button>
      <input ref={input} type="file" accept="application/pdf" className="hidden" aria-label={t('work.choosePdf')} data-testid="work-pdf" onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ''))} />
      {!own && <input className="v-field mt-2 rtl:text-right" dir={url ? 'ltr' : undefined} inputMode="url" autoCapitalize="off" spellCheck={false} aria-label={t('work.pdfLink')} placeholder={t('work.pdfLink')} value={textRaw(item.url)} onChange={(e) => onChange({ url: e.target.value })} />}
      {problem && <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">{problem}</p>}
    </div>
  );
}

/** Photos, as many at once as are chosen. */
function Pictures({ kind, content, onChange }: FormProps) {
  const { t } = useTranslation('cardEditor');
  const input = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState(0);
  const [problem, setProblem] = useState('');
  const key = kind === 'CLIENTS' ? 'logos' : 'images';
  const images = imagesOf(kind, content);
  // Several are on their way at once, so each is added to what is there by then.
  const latest = useRef(images);
  latest.current = images;
  const put = (next: string[]) => {
    latest.current = next;
    onChange((held) => ({ ...held, [key]: next }));
  };
  const take = async (files: File[]) => {
    setProblem('');
    const good = files.filter((f) => f.type.startsWith('image/') && f.size <= MAX_PICTURE);
    if (good.length < files.length) setProblem(t('work.someSkipped'));
    setLeft((n) => n + good.length);
    // In the order they were picked, two at a time.
    for (let i = 0; i < good.length; i += 2) {
      const two = good.slice(i, i + 2);
      const done = await Promise.allSettled(two.map(async (f) => uploadImage(await shrinkPicture(f))));
      const urls = done.flatMap((d) => (d.status === 'fulfilled' ? [d.value] : []));
      const failed = done.find((d) => d.status === 'rejected') as PromiseRejectedResult | undefined;
      if (failed) setProblem((failed.reason as Error)?.message || t('upload.failed'));
      if (urls.length) put([...latest.current, ...urls]);
      setLeft((n) => n - two.length);
    }
  };
  const move = (i: number) => {
    const next = [...images];
    next.unshift(next.splice(i, 1)[0]!);
    put(next);
  };
  return (
    <div>
      <div className="grid grid-cols-4 gap-2">
        {images.map((src, i) => (
          <div key={`${src}-${i}`} className={`relative aspect-square overflow-hidden rounded-[15px] bg-elevated bg-center ${kind === 'CLIENTS' ? 'bg-contain bg-no-repeat' : 'bg-cover'}`} style={{ backgroundImage: `url(${JSON.stringify(src)})` }}>
            {i > 0 && <button type="button" onClick={() => move(i)} aria-label={t('work.makeFirst')} title={t('work.makeFirst')} className="absolute inset-0" />}
            <button type="button" onClick={() => put(images.filter((_, j) => j !== i))} aria-label={t('work.removePicture')} className="absolute end-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white">
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => input.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[15px] bg-elevated text-sm text-muted hover:bg-line">
          <Icon name={left ? 'loader' : 'plus'} size={20} className={left ? 'animate-spin' : undefined} />
          {left ? <span role="status">{t('work.uploading', { count: left })}</span> : t(kind === 'CLIENTS' ? 'work.logos' : 'work.photos')}
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" aria-label={t(kind === 'CLIENTS' ? 'work.logos' : 'work.photos')} data-testid="work-pictures" onChange={(e) => (void take([...(e.target.files ?? [])]), (e.target.value = ''))} />
      <p className="mt-2 text-sm text-muted">{t(images.length > 1 ? 'work.photosHint' : 'work.photosMany')}</p>
      {problem && <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">{problem}</p>}
    </div>
  );
}

function Week({ content, onChange }: FormProps) {
  const { t, i18n } = useTranslation('cardEditor');
  const days = daysOf(content);
  const save = (next: Day[]) => onChange({ ...content, days: next, timezone: textOf(content.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone });
  const set = (i: number, patch: Partial<Day>) => save(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const name = (n: number) => new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + n)));
  const first = days.findIndex((d) => d.on);
  const time = 'h-12 w-[108px] rounded-[13px] bg-elevated px-2 text-center text-base text-ink [&::-webkit-calendar-picker-indicator]:hidden';
  return (
    <div>
      {days.map((d, i) => (
        <div key={i} className="flex min-h-[58px] items-center gap-2.5" data-testid={`day-${i}`}>
          <Toggle on={d.on} onChange={() => set(i, { on: !d.on })} label={name(WEEK[i]!)} />
          <span className="min-w-0 flex-1 truncate text-md text-ink">{name(WEEK[i]!)}</span>
          {d.on ? (
            <>
              <input type="time" className={time} value={d.from} onChange={(e) => e.target.value && set(i, { from: e.target.value })} aria-label={t('work.from', { day: name(WEEK[i]!) })} />
              <input type="time" className={time} value={d.to} onChange={(e) => e.target.value && set(i, { to: e.target.value })} aria-label={t('work.to', { day: name(WEEK[i]!) })} />
            </>
          ) : (
            <span className="text-md text-muted">{t('work.dayOff')}</span>
          )}
        </div>
      ))}
      <button type="button" onClick={() => save(days.map(() => ({ ...(days[first] ?? { from: '10:00', to: '22:00' }), on: true })))} className="v-btn v-btn-ghost mt-2 !h-12 w-full text-md">
        {first < 0 ? t('work.everyDay') : t('work.sameHours', { day: name(WEEK[first]!) })}
      </button>
    </div>
  );
}

/**
 * A menu or a price list: pasted whole, or an entry at a time, under its
 * headings. Enter goes from a name to its price, and from there to a new one.
 */
function MenuForm({ kind, content, onChange, pending }: FormProps) {
  const { t, i18n } = useTranslation('cardEditor');
  const box = useRef<HTMLDivElement>(null);
  const items = itemsOf(kind, content);
  const [bulk, setBulk] = useState('');
  const [pasting, setPasting] = useState(!items.length);
  const [more, setMore] = useState<string | null>(null);
  const found = parseMenu(bulk);
  const save = (next: Item[]) => onChange(withItems(kind, content, next));
  const takeBulk = () => {
    save([...items, ...found.map((x) => ({ id: newId(), ...x }))]);
    setBulk('');
    setPasting(false);
  };
  if (pending) pending.current = pasting && found.length ? takeBulk : null;
  const set = (i: number, patch: Item) => {
    const id = items[i]!.id;
    onChange((held) => withItems(kind, held, itemsOf(kind, held).map((x, j) => ((id ? x.id === id : j === i) ? { ...x, ...patch } : x))));
  };
  const groups = [...new Set(items.map((x) => textOf(x.group)))];
  // At once, not a frame later: whoever types fast is already on the next one.
  const focus = (id: string, field: string) => box.current?.querySelector<HTMLInputElement>(`[data-item="${id}"] [data-field="${field}"]`)?.focus();
  const add = (group: string, after?: number) => {
    const one = { id: newId(), group };
    const at = after ?? items.map((x) => textOf(x.group)).lastIndexOf(group);
    flushSync(() => save(at < 0 ? [...items, one] : [...items.slice(0, at + 1), one, ...items.slice(at + 1)]));
    focus(one.id, 'name');
  };
  const sign = currencySign(content.currency, i18n.language === 'ar' ? 'ar' : 'en');
  return (
    <div ref={box}>
      {pasting && (
        <div className="mb-5">
          <label className="block">
            <span className="mb-1.5 block text-sm text-muted">{t('work.menu.paste')}</span>
            <textarea className="v-field min-h-[170px]" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={t('work.menu.sample')} data-testid="menu-bulk" />
          </label>
          <p className="mt-1.5 text-sm text-muted">{t('work.menu.headings')}</p>
          <button
            type="button"
            disabled={!found.length}
            onClick={takeBulk}
            className="v-btn mt-2.5 !h-12 w-full text-md disabled:opacity-45"
            data-testid="menu-add"
          >
            {found.length ? t('work.menu.addMany', { count: found.length }) : t('work.menu.addNone')}
          </button>
        </div>
      )}
      {groups.map((g, gi) => (
        // A heading's place is its key: typed in, it must not start over.
        <div key={gi} className="mb-4">
          <GroupName value={g} onDone={(name) => save(items.map((x) => (textOf(x.group) === g ? { ...x, group: name } : x)))} />
          {items.map((x, i) => {
            if (textOf(x.group) !== g) return null;
            const id = x.id ?? String(i);
            return (
              <div key={id} data-item={id} className="mb-2" data-testid="menu-item">
                <div className="grid grid-cols-[50px_1fr_84px_36px] items-center gap-1.5">
                  <PictureField size={50} label={t('work.fields.image')} value={textOf(x.image)} onChange={(url) => set(i, { image: url })} />
                  <input
                    data-field="name"
                    className="v-field !px-3"
                    aria-label={t('work.menu.name')}
                    placeholder={t('work.menu.name')}
                    value={textRaw(x.name)}
                    enterKeyHint="next"
                    onChange={(e) => set(i, { name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), focus(id, 'price'))}
                  />
                  <input
                    data-field="price"
                    className="v-field !px-2 text-center"
                    aria-label={t('work.menu.price')}
                    placeholder={sign}
                    inputMode="decimal"
                    value={textRaw(x.price)}
                    enterKeyHint="next"
                    onChange={(e) => set(i, { price: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add(g, i))}
                  />
                  <button type="button" onClick={() => setMore(more === id ? null : id)} aria-expanded={more === id} aria-label={t('work.menu.more', { name: textOf(x.name) })} className="flex h-12 items-center justify-center rounded-[12px] text-muted hover:bg-elevated">
                    <Icon name="dots" size={19} />
                  </button>
                </div>
                {more === id && (
                  <div className="mt-1.5 flex items-center gap-2 ps-[56px]">
                    <input className="v-field min-w-0 flex-1" aria-label={t('work.menu.text')} placeholder={t('work.menu.text')} value={textRaw(x.text)} onChange={(e) => set(i, { text: e.target.value })} />
                    <button type="button" onClick={() => save(items.filter((_, j) => j !== i))} className="min-h-11 shrink-0 px-1.5 text-sm font-medium text-red-700 dark:text-red-400">
                      {t('work.remove')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => add(g)} className="min-h-11 px-1 text-md font-medium text-accent" data-testid="menu-one">
            {t('work.menu.one')}
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {items.length > 0 ? (
          <button type="button" onClick={() => add(t('work.menu.newGroup', { n: groups.length + 1 }))} className="v-btn v-btn-ghost !h-12 flex-1 text-md">
            {t('work.menu.group')}
          </button>
        ) : (
          <button type="button" onClick={() => (setPasting(false), add(''))} className="v-btn v-btn-ghost !h-12 flex-1 text-md" data-testid="menu-start">
            {t('work.menu.byHand')}
          </button>
        )}
        {!pasting && items.length > 0 && (
          <button type="button" onClick={() => setPasting(true)} className="v-btn v-btn-ghost !h-12 flex-1 text-md">
            {t('work.menu.pasteMore')}
          </button>
        )}
      </div>
      {items.length > 0 && (
        <label className="mt-3 flex items-center gap-3 text-sm text-muted">
          <span className="flex-1">{t('work.menu.currency')}</span>
          <select className="h-11 rounded-[13px] bg-elevated px-3 text-md text-ink" value={CURRENCIES.find((c) => c === content.currency) ?? 'EGP'} onChange={(e) => onChange({ ...content, currency: e.target.value })}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** A heading, given to all under it once it is left: half a word must not join another heading's entries. */
function GroupName({ value, onDone }: { value: string; onDone: (name: string) => void }) {
  const { t } = useTranslation('cardEditor');
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className="mb-1 h-11 w-full rounded-[12px] bg-transparent px-1 text-md font-semibold text-ink placeholder:font-normal placeholder:text-muted focus:bg-elevated focus:px-3 focus:outline-none"
      aria-label={t('work.menu.groupName')}
      placeholder={t('work.menu.groupName')}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        if (draft !== null && draft.trim() !== value) onDone(draft.trim());
        setDraft(null);
      }}
    />
  );
}
