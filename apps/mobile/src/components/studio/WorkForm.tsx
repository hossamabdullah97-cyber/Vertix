import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { canPickFiles, pickAndUploadPdf, pickPhotos, uploadImage } from '@/lib/upload';
import { fonts, radius, useColors } from '@/lib/theme';
import { embedOf } from '@/web/profile';
import { bookLabel, CURRENCIES, currencySign, daysOf, imagesOf, isOver, itemsOf, parseMenu, safeHref, textOf, withItems, WEEK, type Day, type Item, type Lang, type Trade, type WorkKind } from '@/web/work';
import { Button, Icon, Row, startSide, Text, Toggle, useFill } from '../ui';
import { Choice, Quiet } from './parts';
import { PictureField } from './PhotoField';
import { TimeField } from './TimeField';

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
type FieldType = 'text' | 'area' | 'url' | 'phone' | 'date' | 'year' | 'image' | 'pdf';
type FieldKey = 'name' | 'text' | 'url' | 'image' | 'before' | 'after' | 'label' | 'address' | 'phone' | 'map' | 'role' | 'until' | 'issuer' | 'year' | 'question' | 'answer';
/** What one entry of each kind asks for, in order (apps/web/components/studio/WorkForm.tsx). */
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
/** As typed, spaces and all. */
const raw = (v: unknown) => (typeof v === 'string' ? v : '');

/** A field whose name is its own placeholder, as entries have them. */
function Line({ label, value, onChange, onBlur, area, keyboard, ltr, center, style, inputRef, onSubmit, testID }: { label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; area?: boolean; keyboard?: KeyboardTypeOptions; ltr?: boolean; center?: boolean; style?: object; inputRef?: (el: TextInput | null) => void; onSubmit?: () => void; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  return (
    <TextInput
      ref={inputRef}
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.faint}
      multiline={area}
      textAlignVertical={area ? 'top' : 'center'}
      keyboardType={keyboard}
      autoCapitalize={ltr ? 'none' : undefined}
      autoCorrect={ltr ? false : undefined}
      returnKeyType={onSubmit ? 'next' : area ? 'default' : 'done'}
      onSubmitEditing={onSubmit}
      submitBehavior={onSubmit ? 'submit' : area ? 'newline' : 'blurAndSubmit'}
      testID={testID}
      style={[{ minWidth: 0, minHeight: area ? 92 : 50, borderRadius: radius.md, backgroundColor: fill, paddingHorizontal: center ? 6 : 14, paddingTop: area ? 13 : 0, color: c.ink, fontFamily: fonts.regular, fontSize: 15, textAlign: center ? 'center' : ltr && value ? 'left' : startSide() }, style]}
    />
  );
}

/** What a section holds, asked for in its own place; every change goes straight to the card. */
export function WorkForm(props: FormProps) {
  const { kind, content, onChange } = props;
  const { t } = useTranslation('cardEditor');
  if (kind === 'PORTFOLIO' || kind === 'CLIENTS') return <Pictures {...props} />;
  if (kind === 'HOURS') return <Week {...props} />;
  if (kind === 'MENU') return <MenuForm {...props} />;
  if (kind === 'SOCIAL')
    return (
      <View style={{ gap: 10 }}>
        <Line label={t('sections.sectionHeading')} value={raw(content.title)} onChange={(title) => onChange({ ...content, title })} testID="work-heading" />
        <Line area label={t('sections.bodyPlaceholder')} value={raw(content.body)} onChange={(body) => onChange({ ...content, body })} style={{ minHeight: 130 }} testID="work-body" />
      </View>
    );
  return <Entries {...props} fields={FIELDS[kind]!} />;
}

function Entries({ kind, content, onChange, trade, lang, fields }: FormProps & { fields: [FieldKey, FieldType][] }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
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
    <View style={{ gap: 10 }}>
      {items.map((x, i) => (
        <View key={x.id ?? i} style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, padding: 12, gap: 10 }} testID="work-item">
          {pictures.length > 0 && (
            <Row gap={10}>
              {pictures.map(([key]) => (
                <PictureField key={key} label={t(`work.fields.${key}`)} value={textOf(x[key])} onChange={(url) => set(i, { [key]: url })} />
              ))}
            </Row>
          )}
          {rest.map(([key, type]) => (
            <EntryField key={key} kind={kind} name={key} type={type} item={x} onChange={(patch) => set(i, patch)} />
          ))}
          {stored.length > 0 && <Quiet label={t('work.remove')} tone="danger" onPress={() => save(items.filter((_, j) => j !== i))} />}
        </View>
      ))}
      <Button label={t(`work.add.${kind}`)} icon="plus" kind="secondary" onPress={() => save([...items, { id: newId() }])} testID="work-more" />
    </View>
  );
}

function EntryField({ kind, name, type, item, onChange }: { kind: WorkKind; name: FieldKey; type: FieldType; item: Item; onChange: (patch: Item) => void }) {
  const { t } = useTranslation('cardEditor');
  const [left, setLeft] = useState(false);
  const value = raw(item[name]);
  const label = t([`work.fields.${kind}_${name}`, `work.fields.${name}`]);
  if (type === 'pdf') return <PdfField item={item} onChange={onChange} />;
  if (type === 'date')
    return (
      <View>
        <TimeField kind="date" label={label} value={value} onChange={(v) => onChange({ [name]: v })} clear={t('work.remove')} />
        {isOver(value, new Date()) && (
          <Text size="sm" tone="warning" style={{ marginTop: 6 }}>
            {t('work.offerOver')}
          </Text>
        )}
      </View>
    );
  const link = type === 'url';
  const problem = left && value.trim() && link ? (!safeHref(value) ? t('work.badLink') : kind === 'VIDEO' && !embedOf(value) ? t('work.videoAsLink') : null) : null;
  return (
    <View>
      <Line
        label={label}
        value={value}
        area={type === 'area'}
        ltr={link || type === 'phone'}
        keyboard={link ? 'url' : type === 'phone' ? 'phone-pad' : type === 'year' ? 'number-pad' : undefined}
        onChange={(v) => (onChange({ [name]: v }), setLeft(false))}
        onBlur={() => setLeft(true)}
        testID={`work-${name}`}
      />
      {problem ? (
        <Text size="sm" tone="warning" style={{ marginTop: 6 }}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

function PdfField({ item, onChange }: { item: Item; onChange: (patch: Item) => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const url = textOf(item.url);
  const own = /\/uploads\//.test(url);
  const take = async () => {
    setProblem('');
    try {
      const got = await pickAndUploadPdf(() => setBusy(true));
      if (got) onChange({ url: got.url, file: got.name, ...(textOf(item.name) ? {} : { name: got.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').slice(0, 80) }) });
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      {(canPickFiles || own) && (
      <Pressable onPress={() => void take()} disabled={busy || !canPickFiles} accessibilityRole="button" testID="work-pdf" style={{ borderRadius: radius.md, backgroundColor: fill, padding: 10 }}>
        <Row gap={12}>
          <View style={{ width: 48, height: 48, borderRadius: 13, backgroundColor: c.elevated, alignItems: 'center', justifyContent: 'center' }}>{busy ? <ActivityIndicator color={c.muted} /> : <Icon name="file-text" size={21} />}</View>
          <View style={{ flex: 1 }}>
            <Text weight="medium" numberOfLines={1}>
              {busy ? t('upload.uploading') : own ? textOf(item.file) || t('work.changePdf') : t('work.choosePdf')}
            </Text>
            <Text size="sm" tone="muted">
              {t('work.pdfHint')}
            </Text>
          </View>
        </Row>
      </Pressable>
      )}
      {!own && <Line label={t('work.pdfLink')} value={raw(item.url)} ltr keyboard="url" onChange={(v) => onChange({ url: v })} />}
      {problem ? (
        <Text size="sm" tone="danger">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

/** Photos, as many at once as are chosen. */
function Pictures({ kind, content, onChange }: FormProps) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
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
  const take = async () => {
    setProblem('');
    const files = await pickPhotos().catch((e: Error) => (setProblem(e.message), []));
    setLeft((n) => n + files.length);
    // In the order they were picked, two at a time.
    for (let i = 0; i < files.length; i += 2) {
      const two = files.slice(i, i + 2);
      const done = await Promise.allSettled(two.map(uploadImage));
      const urls = done.flatMap((d) => (d.status === 'fulfilled' ? [d.value] : []));
      const failed = done.find((d) => d.status === 'rejected');
      if (failed) setProblem((failed.reason as Error)?.message || t('upload.failed'));
      if (urls.length) put([...latest.current, ...urls]);
      setLeft((n) => n - two.length);
    }
  };
  const tile = { width: '23.5%', aspectRatio: 1, borderRadius: radius.md, backgroundColor: fill, overflow: 'hidden' } as const;
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {images.map((src, i) => (
          <View key={`${src}-${i}`} style={tile}>
            <Pressable disabled={!i} onPress={() => put([src, ...images.filter((_, j) => j !== i)])} accessibilityRole="button" accessibilityLabel={t('work.makeFirst')} style={{ flex: 1 }}>
              <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode={kind === 'CLIENTS' ? 'contain' : 'cover'} />
            </Pressable>
            <Pressable onPress={() => put(images.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={t('work.removePicture')} hitSlop={6} style={{ position: 'absolute', top: 4, end: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0, 0, 0, 0.6)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14} color="#FFFFFF" />
            </Pressable>
          </View>
        ))}
        <Pressable onPress={() => void take()} accessibilityRole="button" testID="work-pictures" style={[tile, { alignItems: 'center', justifyContent: 'center', gap: 4 }]}>
          {left ? <ActivityIndicator color={c.muted} /> : <Icon name="plus" size={21} color={c.muted} />}
          <Text size="sm" tone="muted">
            {left ? t('work.uploading', { count: left }) : t(kind === 'CLIENTS' ? 'work.logos' : 'work.photos')}
          </Text>
        </Pressable>
      </View>
      <Text size="sm" tone="muted" style={{ marginTop: 8 }}>
        {t(images.length > 1 ? 'work.photosHint' : 'work.photosMany')}
      </Text>
      {problem ? (
        <Text size="sm" tone="danger" style={{ marginTop: 6 }}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';

function Week({ content, onChange }: FormProps) {
  const { t, i18n } = useTranslation('cardEditor');
  const days = daysOf(content);
  const save = (next: Day[]) => onChange({ ...content, days: next, timezone: textOf(content.timezone) || zone() });
  const set = (i: number, patch: Partial<Day>) => save(days.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const name = (n: number) => new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + n)));
  const first = days.findIndex((d) => d.on);
  return (
    <View>
      {days.map((d, i) => {
        const day = name(WEEK[i]!);
        return (
          <Row key={i} gap={9} style={{ minHeight: 60 }}>
            <Toggle value={d.on} onChange={() => set(i, { on: !d.on })} label={day} testID={`day-${i}`} />
            <Text style={{ flex: 1 }} numberOfLines={1}>
              {day}
            </Text>
            {d.on ? (
              <>
                <TimeField compact label={t('work.from', { day })} value={d.from} onChange={(from) => set(i, { from })} />
                <TimeField compact label={t('work.to', { day })} value={d.to} onChange={(to) => set(i, { to })} />
              </>
            ) : (
              <Text tone="muted">{t('work.dayOff')}</Text>
            )}
          </Row>
        );
      })}
      <Button kind="secondary" style={{ marginTop: 8 }} label={first < 0 ? t('work.everyDay') : t('work.sameHours', { day: name(WEEK[first]!) })} onPress={() => save(days.map(() => ({ ...(days[first] ?? { from: '10:00', to: '22:00' }), on: true })))} testID="work-every-day" />
    </View>
  );
}

/**
 * A menu or a price list: pasted whole, or an entry at a time, under its
 * headings. "Next" goes from a name to its price, and from there to a new one.
 */
function MenuForm({ kind, content, onChange, pending }: FormProps) {
  const { t, i18n } = useTranslation('cardEditor');
  const c = useColors();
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
  const fields = useRef(new Map<string, TextInput | null>());
  // A new entry is written in as soon as it is drawn.
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (!next.current) return;
    fields.current.get(`${next.current}:name`)?.focus();
    next.current = null;
  });
  const add = (group: string, after?: number) => {
    const one = { id: newId(), group };
    const at = after ?? items.map((x) => textOf(x.group)).lastIndexOf(group);
    next.current = one.id;
    save(at < 0 ? [...items, one] : [...items.slice(0, at + 1), one, ...items.slice(at + 1)]);
  };
  const sign = currencySign(content.currency, i18n.language === 'ar' ? 'ar' : 'en');
  return (
    <View style={{ gap: 14 }}>
      {pasting && (
        <View style={{ gap: 9 }}>
          <Text size="sm" tone="muted">
            {t('work.menu.paste')}
          </Text>
          <Line area label={t('work.menu.sample')} value={bulk} onChange={setBulk} style={{ minHeight: 170 }} testID="menu-bulk" />
          <Text size="sm" tone="muted">
            {t('work.menu.headings')}
          </Text>
          <Button
            label={found.length ? t('work.menu.addMany', { count: found.length }) : t('work.menu.addNone')}
            disabled={!found.length}
            testID="menu-add"
            onPress={takeBulk}
          />
        </View>
      )}
      {groups.map((g, gi) => (
        // A heading's place is its key: typed in, it must not start over.
        <View key={gi} style={{ gap: 8 }}>
          <GroupName value={g} onDone={(name) => save(items.map((x) => (textOf(x.group) === g ? { ...x, group: name } : x)))} />
          {items.map((x, i) => {
            if (textOf(x.group) !== g) return null;
            const id = x.id ?? String(i);
            return (
              <View key={id} style={{ gap: 7 }} testID="menu-item">
                <Row gap={6}>
                  <PictureField size={50} label={t('work.fields.image')} value={textOf(x.image)} onChange={(image) => set(i, { image })} />
                  <Line label={t('work.menu.name')} value={raw(x.name)} onChange={(name) => set(i, { name })} inputRef={(el) => void fields.current.set(`${id}:name`, el)} onSubmit={() => fields.current.get(`${id}:price`)?.focus()} style={{ flex: 1 }} testID="menu-name" />
                  <Line label={sign} center value={raw(x.price)} onChange={(price) => set(i, { price })} keyboard="decimal-pad" inputRef={(el) => void fields.current.set(`${id}:price`, el)} onSubmit={() => add(g, i)} style={{ width: 82 }} testID="menu-price" />
                  <Pressable onPress={() => setMore(more === id ? null : id)} accessibilityRole="button" accessibilityLabel={t('work.menu.more', { name: textOf(x.name) })} hitSlop={4} style={{ width: 32, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="dots" size={19} color={c.muted} />
                  </Pressable>
                </Row>
                {more === id && (
                  <Row gap={10} style={{ paddingStart: 56 }}>
                    <Line label={t('work.menu.text')} value={raw(x.text)} onChange={(v) => set(i, { text: v })} style={{ flex: 1 }} />
                    <Quiet label={t('work.remove')} tone="danger" onPress={() => save(items.filter((_, j) => j !== i))} />
                  </Row>
                )}
              </View>
            );
          })}
          <Quiet label={t('work.menu.one')} onPress={() => add(g)} testID="menu-one" />
        </View>
      ))}
      <Row gap={8}>
        {items.length > 0 ? (
          <Button kind="secondary" style={{ flex: 1 }} label={t('work.menu.group')} onPress={() => add(t('work.menu.newGroup', { n: groups.length + 1 }))} />
        ) : (
          <Button kind="secondary" style={{ flex: 1 }} label={t('work.menu.byHand')} onPress={() => (setPasting(false), add(''))} testID="menu-start" />
        )}
        {!pasting && items.length > 0 && <Button kind="secondary" style={{ flex: 1 }} label={t('work.menu.pasteMore')} onPress={() => setPasting(true)} />}
      </Row>
      {items.length > 0 && <Choice label={t('work.menu.currency')} value={CURRENCIES.find((x) => x === content.currency) ?? 'EGP'} options={CURRENCIES.map((x) => ({ value: x, label: x }))} onChange={(currency) => onChange({ ...content, currency })} />}
    </View>
  );
}

/** A heading, given to all under it once it is left: half a word must not join another heading's entries. */
function GroupName({ value, onDone }: { value: string; onDone: (name: string) => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      value={draft ?? value}
      onChangeText={setDraft}
      onBlur={() => {
        if (draft !== null && draft.trim() !== value) onDone(draft.trim());
        setDraft(null);
      }}
      accessibilityLabel={t('work.menu.groupName')}
      placeholder={t('work.menu.groupName')}
      placeholderTextColor={c.faint}
      returnKeyType="done"
      style={{ height: 46, color: c.ink, fontFamily: fonts.semibold, fontSize: 16, textAlign: startSide() }}
    />
  );
}
