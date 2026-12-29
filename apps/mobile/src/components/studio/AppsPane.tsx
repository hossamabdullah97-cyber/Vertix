import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import type { CardAction } from '@/lib/card-editor';
import { currentLang } from '@/lib/i18n';
import { useStudio } from '@/lib/studio';
import { fonts, radius, useColors } from '@/lib/theme';
import { accountProblem, APP_HOME, checkUrl, isAccount, isLink, valueFromPaste } from '@/web/accounts';
import { configFor, detectLink, detectMany, FIRST_APPS, handlePrefix, inputOf, isQuickAction, kindByKey, kindOf, LINK_CATEGORIES, LINK_KINDS, quickByDefault, valueOf, valueProblem, type Found, type LinkKind } from '@/web/link-kinds';
import { BrandTile } from '../BrandTile';
import { Badge, Button, Field, Icon, Notice, Row, Sheet, startSide, Text, useFill } from '../ui';
import { CheckRow, Quiet, RoundButton } from './parts';

/** The card's own "Save the number" is always there, so it is not offered as one more app. */
const OFFERED = LINK_KINDS.filter((k) => k.key !== 'SAVE_CONTACT');
/** Rows shown before "More apps". */
const FIRST_SHOWN = 8;
type RowOf = { id: string; kind: LinkKind; action?: CardAction };
const KEYBOARD = { phone: 'phone-pad', email: 'email-address', url: 'url', handle: 'default', place: 'default', none: 'default' } as const;
const bare = (v: string) => v.trim().toLowerCase().replace(/\/+$/, '');

/**
 * The card's apps as a plain form: each has its own line to write the number
 * or username in, and only those written show on the card. One box over them
 * finds an app by its name or takes whatever is pasted
 * (apps/web/components/studio/AppsPane.tsx).
 */
export function AppsPane({ onEdit, onAsk, onPayments }: { /** An app's finer choices. */ onEdit: (a: CardAction) => void; /** An app not on the card yet, in its own page: to fill in, or for help finding it. */ onAsk: (kind: LinkKind, initial?: string) => void; onPayments: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { actions, vcard, addMany, uiLang } = useStudio();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [everything, setEverything] = useState(false);
  // Where each row stands, kept while the page is open: a row filled in does not jump away.
  const places = useRef<string[]>([]);
  // A paste of several: what was found, each ticked unless the card has it already.
  const [many, setMany] = useState<(Found & { on: boolean; had: boolean })[] | null>(null);
  const [adding, setAdding] = useState(false);
  const label = (k: LinkKind) => (uiLang === 'ar' ? k.arLabel : k.label);

  const query = text.trim().toLowerCase();
  const matches = useMemo(() => (query ? OFFERED.filter((k) => k.label.toLowerCase().includes(query) || k.arLabel.includes(query) || k.arShort?.includes(query)) : []), [query]);
  const has = (f: Found) => actions.some((a) => kindOf(a).key === f.kind.key && bare(valueOf(kindOf(a), a.config)) === bare(f.value));

  const add = (kind: LinkKind, initial?: string) => {
    setText('');
    setPhone(null);
    setUnknown(false);
    const known = kind.type === 'CALL' || kind.type === 'WHATSAPP' ? vcard.phone : kind.type === 'EMAIL' ? vcard.email : '';
    const value = typeof known === 'string' ? known.trim() : '';
    // Added at once when the card already knows its number or address, else asked for.
    if (initial === undefined && value && !valueProblem(kind, value) && !actions.some((a) => kindOf(a).key === kind.key)) return void addMany([{ kind, value }]).catch(() => undefined);
    onAsk(kind, initial ?? (value || undefined));
  };
  /** What was typed or pasted: several things, one of them, or an app's name. */
  const take = (raw: string) => {
    setUnknown(false);
    setPhone(null);
    const all = detectMany(raw);
    // Things pasted, not buttons: a number is one, though it makes two.
    const things = new Set(all.map((f) => (f.kind.type === 'CALL' || f.kind.type === 'WHATSAPP' ? `phone:${f.value}` : `${f.kind.key}:${f.value}`))).size;
    if (things >= 2) {
      setMany(all.map((f) => ({ ...f, had: has(f), on: !has(f) })));
      setText('');
      return;
    }
    const found = detectLink(raw);
    if (found && 'phone' in found) return setPhone(found.phone);
    if (found) return add(found.kind, found.value);
    if (matches[0]) return add(matches[0]);
    setUnknown(!!raw.trim());
  };
  const paste = async () => {
    const got = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (!got) return;
    setText(got);
    if (detectLink(got) || detectMany(got).length) take(got);
  };

  if (many) {
    const chosen = many.filter((f) => f.on);
    return (
      <View style={{ gap: 12 }} testID="links-many">
        <View>
          <Text weight="semibold">{t('linksPanel.many.title', { count: many.length })}</Text>
          <Text size="sm" tone="muted">
            {t('linksPanel.many.hint')}
          </Text>
        </View>
        {many.map((f, i) => (
          <CheckRow key={`${f.kind.key}-${f.value}`} on={f.on} onChange={(on) => setMany(many.map((x, j) => (j === i ? { ...x, on } : x)))}>
            <Row gap={12} style={{ minHeight: 56 }}>
              <BrandTile icon={f.kind.icon} color={f.kind.color} size={42} />
              <View style={{ flex: 1 }}>
                <Text weight="medium" numberOfLines={1}>
                  {label(f.kind)}
                </Text>
                <Text size="sm" tone="muted" numberOfLines={1}>
                  {f.value}
                </Text>
              </View>
              {f.had && <Badge label={t('linksPanel.many.had')} />}
            </Row>
          </CheckRow>
        ))}
        <Row gap={8}>
          <Button
            label={t('linksPanel.many.add', { count: chosen.length })}
            busy={adding}
            disabled={!chosen.length}
            style={{ flex: 1 }}
            testID="links-many-add"
            onPress={() => {
              setAdding(true);
              addMany(chosen)
                .then(() => setMany(null), () => undefined)
                .finally(() => setAdding(false));
            }}
          />
          <Button label={t('linksPanel.many.cancel')} kind="secondary" disabled={adding} onPress={() => setMany(null)} />
        </Row>
      </View>
    );
  }

  const row = (r: RowOf) => <AppRow key={r.id} kind={r.kind} action={r.action} name={uiLang === 'ar' ? (r.kind.arShort ?? r.kind.arLabel) : r.kind.label} onMore={() => (r.action ? onEdit(r.action) : onAsk(r.kind))} />;
  // The row an app has: its kind's own for the first of each, so filling an empty row keeps it (and the keyboard) in place.
  const rows: RowOf[] = [];
  const taken = new Set<string>();
  for (const a of actions) {
    const kind = kindOf(a);
    rows.push({ id: taken.has(kind.key) ? a.id : kind.key, kind, action: a });
    taken.add(kind.key);
  }
  for (const key of FIRST_APPS) if (!taken.has(key)) rows.push({ id: key, kind: kindByKey(key)! });
  for (const x of rows) if (!places.current.includes(x.id)) places.current.push(x.id);
  rows.sort((a, b) => places.current.indexOf(a.id) - places.current.indexOf(b.id));
  const found = query ? matches.map((kind) => rows.find((x) => x.id === kind.key) ?? { id: kind.key, kind }) : [];
  const shown = everything ? rows : rows.filter((x, n) => x.action || n < Math.max(FIRST_SHOWN, actions.length));

  return (
    <View style={{ gap: 18 }}>
      <View>
        <Row gap={10} style={{ backgroundColor: c.canvas, borderRadius: radius.md, paddingStart: 16 }}>
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            value={text}
            onChangeText={(v) => {
              // A paste lands whole: more than a word at once is looked into straight away.
              const pasted = v.length - text.length > 4 && (detectLink(v) || detectMany(v).length > 0);
              setText(v);
              setUnknown(false);
              setPhone(null);
              if (pasted) take(v);
            }}
            onSubmitEditing={() => take(text)}
            placeholder={t('appsPart.find')}
            placeholderTextColor={c.muted}
            accessibilityLabel={t('appsPart.find')}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            style={{ flex: 1, minWidth: 0, minHeight: 46, color: c.ink, fontFamily: fonts.regular, fontSize: text ? 15 : 13.5, textAlign: startSide() }}
            testID="link-paste"
          />
          {!text && (
            <Pressable onPress={() => void paste()} accessibilityRole="button" style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 16 }} testID="apps-paste">
              <Text size="sm" weight="medium" tone="accent">
                {t('accounts.paste')}
              </Text>
            </Pressable>
          )}
        </Row>
        {phone && (
          <View style={{ marginTop: 12, gap: 8 }}>
            <Text size="sm" tone="muted">
              {t('linksPanel.phoneAs')}
            </Text>
            <Row gap={8}>
              {(['WHATSAPP', 'CALL'] as const).map((key) => {
                const kind = kindByKey(key)!;
                return (
                  <Pressable key={key} onPress={() => add(kind, phone)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, borderRadius: 14, backgroundColor: c.canvas, paddingStart: 7, paddingEnd: 15 }}>
                    <BrandTile icon={kind.icon} color={kind.color} size={32} />
                    <Text weight="medium">{label(kind)}</Text>
                  </Pressable>
                );
              })}
            </Row>
          </View>
        )}
        {unknown && (
          <Text size="sm" tone="warning" style={{ marginTop: 8 }}>
            {t('appsPart.unknown')}
          </Text>
        )}
      </View>

      {query && !phone ? (
        <View>{found.map(row)}</View>
      ) : (
        <>
          <View testID="apps-rows">{shown.map(row)}</View>
          {everything ? (
            LINK_CATEGORIES.map((cat) => {
              const kinds = OFFERED.filter((k) => k.category === cat && !rows.some((x) => x.id === k.key));
              return kinds.length ? (
                <View key={cat}>
                  <Text size="sm" tone="muted" style={{ marginBottom: 4 }}>
                    {t(`platformPicker.categories.${cat}`)}
                  </Text>
                  {kinds.map((kind) => row({ id: kind.key, kind }))}
                </View>
              ) : null;
            })
          ) : (
            <Button small style={{ alignSelf: 'flex-start' }} label={t('appsPart.moreApps')} kind="secondary" onPress={() => setEverything(true)} testID="apps-more" />
          )}
          <Pressable onPress={onPayments} accessibilityRole="button" testID="apps-payments">
            <Row gap={12} style={{ minHeight: 54, borderRadius: radius.md, backgroundColor: c.canvas, paddingHorizontal: 16 }}>
              <Icon name="wallet" size={20} color={c.muted} />
              <Text weight="medium" style={{ flex: 1 }}>
                {t('appsPart.payments')}
              </Text>
              <Icon name="chevron-down" size={17} color={c.faint} />
            </Row>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** One app and its line: written in it, it is on the card; emptied, it is off it. */
function AppRow({ kind, action, name, onMore }: { kind: LinkKind; action?: CardAction; name: string; onMore: () => void }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { saveRow, removeApp } = useStudio();
  const input = inputOf(kind);
  const account = isAccount(kind.key) ? kind.key : null;
  const stored = action ? valueOf(kind, action.config) : '';
  const [draft, setDraft] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const value = draft ?? stored;
  const wrong = account && value.trim() ? accountProblem(account, value) : null;
  const missing = value.trim() ? valueProblem(kind, value) : null;
  const problem = wrong ? t(`accounts.problem.${wrong}`) : missing ? t(`composer.problems.${missing}`) : null;

  const done = async () => {
    setFocused(false);
    if (draft === null || busy) return;
    const v = isLink(draft.trim()) ? valueFromPaste(kind, draft) : draft.trim();
    if (v === stored.trim()) return setDraft(null);
    if (!v) {
      setDraft(null);
      if (action) void removeApp(action);
      return;
    }
    setDraft(v);
    setChecked(true);
    if ((account && accountProblem(account, v)) || valueProblem(kind, v)) return;
    setBusy(true);
    try {
      await saveRow(kind, v, action);
      setDraft(null);
    } catch {
      // The banner says why; what was written stays to try again.
    } finally {
      setBusy(false);
    }
  };
  const help = !action && account && APP_HOME[account];
  return (
    <View style={{ paddingVertical: 5 }} testID={`app-${kind.key}`}>
      <Row gap={14}>
        <View style={{ opacity: action && !action.isActive ? 0.35 : 1 }}>
          <BrandTile icon={kind.icon} color={kind.color} size={40} />
        </View>
        {input === 'none' ? (
          <Text style={{ flex: 1 }}>{name}</Text>
        ) : (
          // An address and a username read left to right in both languages.
          <View style={{ flex: 1, height: 46, borderBottomWidth: 1, borderBottomColor: checked && problem ? c.danger : focused ? c.accent : c.line, flexDirection: 'row', direction: 'ltr', alignItems: 'center', overflow: 'hidden' }}>
            {input === 'handle' && (
              <Text size="xs" tone="muted" numberOfLines={1} style={{ maxWidth: '58%', flexShrink: 0 }}>
                {handlePrefix(kind)}
              </Text>
            )}
            <TextInput
              accessibilityLabel={name}
              value={value}
              onChangeText={(v) => {
                // A whole link pasted becomes what goes in this line.
                setDraft(v.length - value.length > 4 ? valueFromPaste(kind, v) : v);
                setChecked(false);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => void done()}
              placeholder={input === 'handle' ? t('composer.placeholders.handle') : name}
              placeholderTextColor={c.muted}
              keyboardType={KEYBOARD[input]}
              autoComplete={input === 'phone' ? 'tel' : input === 'email' ? 'email' : 'off'}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              style={{ flex: 1, minWidth: 0, height: '100%', color: c.ink, fontFamily: fonts.regular, fontSize: 14.5, paddingLeft: input === 'handle' ? 1 : 0, paddingRight: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}), textAlign: input === 'handle' || (value && input !== 'place') ? 'left' : startSide() }}
              testID={`app-${kind.key}-input`}
            />
          </View>
        )}
        <View style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? (
            <ActivityIndicator color={c.muted} />
          ) : action || help ? (
            <Pressable onPress={onMore} hitSlop={6} accessibilityRole="button" accessibilityLabel={t(action ? 'linksPanel.editNamed' : 'accounts.dontKnowNamed', { name })} testID={`app-${kind.key}-more`}>
              <Icon name={action ? (action.isActive ? 'dots' : 'eye-off') : 'help'} size={20} color={action ? c.ink : c.muted} />
            </Pressable>
          ) : null}
        </View>
      </Row>
      {checked && problem ? (
        <Text size="sm" tone="danger" style={{ marginStart: 54, marginTop: 4 }}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Adding an app, or changing one: the one thing it needs, typed or pasted
 * with a tap, checked before it reaches the card, with the way to find it for
 * whoever does not know it (apps/web/components/cards/LinkComposer.tsx).
 */
export function Composer({ open, onClose, onSubmit, plain = false }: { open: { kind: LinkKind; action?: CardAction; initial?: string } | null; onClose: () => void; /** What is done with it; by default it goes on the card. */ onSubmit?: (kind: LinkKind, value: string) => void; plain?: boolean }) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  // What it is closing on stays drawn while it slides away.
  const last = useRef(open);
  if (open) last.current = open;
  const it = open ?? last.current;
  const name = it ? (currentLang() === 'ar' ? it.kind.arLabel : it.kind.label) : '';
  return (
    <Sheet visible={!!open} title={it?.action ? t('composer.editTitle', { name }) : t('composer.addTitle', { name })} onClose={onClose} closeLabel={app('common.close')}>
      {it && <ComposerForm key={`${it.kind.key}:${it.action?.id ?? 'new'}:${it.initial ?? ''}`} {...it} name={name} onClose={onClose} onSubmit={onSubmit} plain={plain} />}
    </Sheet>
  );
}

function ComposerForm({ kind, action, initial, name, onClose, onSubmit, plain }: { kind: LinkKind; action?: CardAction; initial?: string; name: string; onClose: () => void; onSubmit?: (kind: LinkKind, value: string) => void; plain: boolean }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
  const config = action?.config ?? {};
  const [value, setValue] = useState(action ? valueOf(kind, config) : (initial ?? ''));
  const [message, setMessage] = useState(typeof config.text === 'string' ? config.text : '');
  const [primary, setPrimary] = useState(config.isPrimary === true);
  const [shown, setShown] = useState(false);
  const [help, setHelp] = useState(false);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<TextInput>(null);
  useEffect(() => {
    // Changing one may be about its place or hiding it: no keyboard over those until the field is tapped.
    if (action) return;
    const timer = setTimeout(() => field.current?.focus(), 350);
    return () => clearTimeout(timer);
  }, [action]);

  const input = inputOf(kind);
  const account = isAccount(kind.key) ? kind.key : null;
  const missing = valueProblem(kind, value);
  const wrong = account && missing !== 'required' ? accountProblem(account, value) : null;
  const problem = wrong ? t(`accounts.problem.${wrong}`) : missing ? t(`composer.problems.${missing}`) : null;
  const check = account ? checkUrl(account, value) : null;
  const home = account ? APP_HOME[account] : undefined;

  const paste = async () => {
    setNote('');
    const got = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (!got) return setNote(t('accounts.pasteEmpty'));
    setValue(valueFromPaste(kind, got));
    setShown(true);
  };
  return (
    <>
      <Row gap={14}>
        <BrandTile icon={kind.icon} color={kind.color} size={50} />
        <Text tone="muted" style={{ flex: 1 }}>
          {t(`composer.ask.${input}`)}
        </Text>
      </Row>
      {input === 'none' ? (
        <Notice>{t('composer.saveContactHint')}</Notice>
      ) : (
        <View>
          <Text size="sm" tone="muted" style={{ marginBottom: 7 }}>
            {t(`composer.fields.${input}`)}
          </Text>
          <View style={{ height: 56, borderRadius: radius.md, backgroundColor: fill, borderWidth: 1.5, borderColor: shown && problem ? c.danger : fill, flexDirection: 'row', direction: 'ltr', alignItems: 'center' }}>
            {input === 'handle' && (
              <Text size="sm" tone="muted" style={{ paddingLeft: 14 }}>
                {handlePrefix(kind)}
              </Text>
            )}
            <TextInput
              ref={field}
              value={value}
              onChangeText={(v) => (setNote(''), setValue(v.length - value.length > 4 ? valueFromPaste(kind, v) : v))}
              onBlur={() => value && setShown(true)}
              placeholder={t(`composer.placeholders.${input as 'url'}`)}
              placeholderTextColor={c.faint}
              accessibilityLabel={t(`composer.fields.${input}`)}
              keyboardType={KEYBOARD[input]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              style={{ flex: 1, minWidth: 0, height: '100%', color: c.ink, fontFamily: fonts.regular, fontSize: 17, paddingLeft: input === 'handle' ? 1 : 14, textAlign: input === 'place' ? startSide() : 'left' }}
              testID="composer-value"
            />
            {check ? (
              <Pressable onPress={() => void Linking.openURL(check)} accessibilityRole="link" accessibilityLabel={t('accounts.checkNamed', { name })} style={{ height: '100%', justifyContent: 'center', paddingHorizontal: 16 }}>
                <Text weight="medium" tone="accent">
                  {t('accounts.check')}
                </Text>
              </Pressable>
            ) : !value && input !== 'place' ? (
              <Pressable onPress={() => void paste()} accessibilityRole="button" style={{ height: '100%', justifyContent: 'center', paddingHorizontal: 16 }} testID="composer-paste">
                <Text weight="medium" tone="accent">
                  {t('accounts.paste')}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Text size="sm" tone={shown && problem ? 'danger' : note ? 'warning' : 'muted'} style={{ marginTop: 7 }}>
            {shown && problem ? problem : note || t(`composer.hints.${input}`)}
          </Text>
          {home && !action && (
            <View style={{ marginTop: 4 }}>
              <Quiet label={t('accounts.dontKnow')} onPress={() => setHelp(!help)} />
              {help && (
                <View style={{ borderRadius: radius.md, backgroundColor: c.canvas, padding: 16, gap: 12 }}>
                  <Text tone="muted">{t(account === 'FACEBOOK' || account === 'LINKEDIN' ? 'accounts.howMe' : 'accounts.how', { name })}</Text>
                  <Button label={t('accounts.openApp', { name })} onPress={() => void Linking.openURL(home)} />
                </View>
              )}
            </View>
          )}
        </View>
      )}
      {kind.type === 'WHATSAPP' && !plain && <Field label={`${t('links.whatsappMessage')} (${t('sections.optional')})`} value={message} onChangeText={setMessage} placeholder={t('links.whatsappMessagePlaceholder')} />}
      {action && !plain && (
        <CheckRow on={primary} onChange={setPrimary}>
          {t('links.primaryRedirect')}
        </CheckRow>
      )}
      {failed ? <Notice tone="danger">{failed}</Notice> : null}
      {action && !plain && <Place action={action} />}
      <SaveApp
        busy={busy}
        action={plain ? undefined : action}
        onClose={onClose}
        label={action ? t('composer.save') : t('composer.add')}
        onSave={async (save) => {
          setShown(true);
          if (problem) return field.current?.focus();
          if (onSubmit) return onSubmit(kind, value.trim());
          const base = { ...config };
          for (const k of ['phone', 'email', 'url', 'query']) delete base[k];
          const next: Record<string, unknown> = { ...base, ...configFor(kind, value), isQuick: action ? isQuickAction(action) : quickByDefault(kind) };
          if (kind.type === 'WHATSAPP') {
            if (message.trim()) next.text = message.trim();
            else delete next.text;
          }
          if (primary) next.isPrimary = true;
          else delete next.isPrimary;
          setBusy(true);
          setFailed('');
          try {
            await save?.(kind, next, action);
            onClose();
          } catch (e) {
            setFailed((e as Error).message);
            setBusy(false);
          }
        }}
      />
      {plain && action ? <Quiet label={t('upload.remove')} tone="danger" onPress={() => onSubmit?.(kind, '')} /> : null}
    </>
  );
}

/** One place earlier or later among the card's apps. */
function Place({ action }: { action: CardAction }) {
  const { t } = useTranslation('cardEditor');
  const { actions, reorderApps } = useStudio();
  const ids = actions.map((a) => a.id);
  const i = ids.indexOf(action.id);
  const to = (j: number) => {
    const next = ids.filter((x) => x !== action.id);
    next.splice(j, 0, action.id);
    reorderApps(next);
  };
  if (ids.length < 2) return null;
  return (
    <Row gap={8}>
      <Text tone="muted" style={{ flex: 1 }}>
        {t('appsPart.place')}
      </Text>
      <RoundButton icon="arrow-left" flip label={t('appsPart.earlier')} disabled={i <= 0} onPress={() => to(i - 1)} testID="composer-back" />
      <RoundButton icon="arrow" flip label={t('appsPart.later')} disabled={i === ids.length - 1} onPress={() => to(i + 1)} testID="composer-forward" />
    </Row>
  );
}

type SaveApp = ReturnType<typeof useStudio>['saveApp'];
function SaveApp({ busy, action, label, onSave, onClose }: { busy: boolean; action?: CardAction; label: string; onSave: (save: SaveApp | null) => void; onClose: () => void }) {
  const { t } = useTranslation('cardEditor');
  const { saveApp, showApp, removeApp, actions } = useStudio();
  // As it is now: it may have been hidden or changed since it was picked.
  const now = action && (actions.find((a) => a.id === action.id) ?? action);
  return (
    <Row gap={8}>
      <Button label={label} busy={busy} onPress={() => onSave(saveApp)} style={{ flex: 1 }} testID="composer-submit" />
      {now && (
        <>
          <RoundButton size={52} icon={now.isActive ? 'eye-off' : 'eye'} label={t(now.isActive ? 'composer.hide' : 'composer.show')} onPress={() => (onClose(), showApp(now, !now.isActive))} testID="composer-hide" />
          <RoundButton size={52} icon="trash" tone="danger" label={t('links.delete')} onPress={() => (onClose(), void removeApp(now))} testID="composer-delete" />
        </>
      )}
    </Row>
  );
}
