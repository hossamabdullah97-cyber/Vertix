import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { identityOf, ltr, type FullCard } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { whatsappHref, type Lead } from '@/lib/crm';
import { date } from '@/lib/format';
import type { Plan } from '@/lib/follow-ups';
import { buzz, tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { alreadyKept, enough, meetingBody, newId, placesFor, reminderAt, REMINDERS, stay, type Moment as Said, type Person } from '@/lib/meeting';
import { write } from '@/lib/outbox';
import { useSession } from '@/lib/session';
import { FLOAT, useColors } from '@/lib/theme';
import { pickPhoto, uploadImage, type ImageSource } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import type { Occasion } from '@/web/occasions';
import { GlassButton, LightBar } from '../hero';
import { Press, Rise } from '../motion';
import { Mark } from '../Setting';
import { Glow } from '../Stage';
import { askSource } from '../studio/PhotoField';
import { Word } from '../studio/parts';
import { toast } from '../Toast';
import { Button, faceColor, Field, Icon, initialsOf, Notice, OnTile, Row, Text, Toggle } from '../ui';

const WARMTHS = [
  { key: 'COLD', icon: 'handshake' },
  { key: 'WARM', icon: 'star' },
  { key: 'HOT', icon: 'flame' },
] as const;
const QUICK = ['quote', 'meet', 'send'] as const;

/**
 * The moment of meeting someone, on one page: who they are, where, how it
 * went, and what comes next. It is all sent at once, so it is kept whole
 * without a connection too, and the next person is one tap away.
 */
export function Moment({ start, extra, source, typing = false, over, onLeave, onNext }: { start: Person; /** Read off their card, with no place of its own. */ extra?: string; source: 'card_scan' | 'in_person'; /** Nothing is known yet: their details are written here. */ typing?: boolean; /** Stands over the details to be written. */ over?: ReactNode; onLeave: () => void; onNext: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const { me } = useSession();
  const leads = useApi<Lead[]>('/leads');
  const occasions = useApi<Occasion[]>('/orgs/occasions');
  const cards = useApi<FullCard[]>('/cards');

  const scroll = useRef<ScrollView>(null);
  const at = useRef(0);
  useKeepInSight(scroll, at, BAR);

  const [who, setWho] = useState(start);
  const [writing, setWriting] = useState(typing);
  const [more, setMore] = useState(false);
  const set = (k: keyof Person) => (v: string) => setWho((p) => ({ ...p, [k]: v }));

  // Likely where they are already: chosen for them until they choose.
  const { likely, places } = useMemo(() => placesFor(occasions.data ?? [], leads.data ?? []), [occasions.data, leads.data]);
  const [place, setPlace] = useState<string | null>(null);
  const [elsewhere, setElsewhere] = useState(false);
  const here = place ?? likely;

  const [warmth, setWarmth] = useState<Said['warmth']>('WARM');
  const [note, setNote] = useState('');
  const [remind, setRemind] = useState<Said['remind'] | undefined>(undefined);
  // Someone very interested is followed up the next day, unless it is said otherwise.
  const reminder = remind === undefined ? (warmth === 'HOT' ? 'tomorrow' : null) : remind;

  const plan = useApi<Plan>(`/follow-ups/plan?lang=${currentLang()}`);
  const [follow, setFollow] = useState(false);
  const reachable = !!(who.phone.trim() || who.email.trim());
  const following = follow && reachable;

  const [photo, setPhoto] = useState<string | null>(null);
  const upload = useRef<Promise<string | null> | null>(null);
  const [sending, setSending] = useState(false);
  const from = async (s: ImageSource) => {
    const f = await pickPhoto(s, [1, 1]).catch(() => null);
    if (!f) return;
    setPhoto(f.uri);
    setSending(true);
    const mine = uploadImage(f).catch(() => null);
    upload.current = mine;
    void mine.finally(() => upload.current === mine && setSending(false));
  };
  const askPhoto = () => askSource(t('moment.addPhoto'), { camera: t('editor.takePhoto'), library: t('editor.choosePhoto'), cancel: t('common.cancel') }, (s) => void from(s));

  const [id] = useState(newId);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string | null } | null>(null);

  const name = who.name.trim() || who.company.trim() || who.phone.trim() || who.email.trim();
  /** Whose initials stand for them: nobody's, for a number alone. */
  const called = who.name.trim() || who.company.trim();
  const kept = alreadyKept(leads.data ?? [], who);
  const wa = who.phone.trim() ? whatsappHref(who.phone) : null;
  const color = source === 'card_scan' && start.name ? faceColor(start.name) : c.brand;

  const mine = cards.data?.find((x) => x.ownerId === me?.id && x.isPublished);
  const message = () => {
    const company = mine ? identityOf(mine).company.trim() : '';
    const self = (me?.name ?? '').trim().split(/\s+/)[0] ?? '';
    return [
      who.name.trim() ? t('lead.say.hello', { name: who.name.trim().split(/\s+/)[0] }) : t('lead.say.helloOnly'),
      self ? t(company ? 'lead.say.meFrom' : 'lead.say.me', { me: self, company }) : '',
      here ? t('lead.say.metAt', { place: here }) : t('lead.say.glad'),
      mine ? `\n${t('lead.say.card', { url: cardUrl(mine.slug) })}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  async function save(send: boolean) {
    if (busy || !enough(who)) return;
    setBusy(send ? 'send' : 'save');
    setError(null);
    try {
      const photoUrl = photo ? await upload.current : null;
      const body = meetingBody(who, { place: here, warmth, note, remind: reminder, follow: following ? currentLang() : null }, { id, source, extra, photoUrl, task: t('lead.remind.task', { name }), whatsapp: send && !!wa });
      const r = await write<{ id: string }>('/leads', { method: 'POST', json: body, once: true });
      buzz('done');
      stay(here);
      if (photo && !photoUrl) toast(t('moment.photoLost'));
      setDone({ id: r.queued ? null : r.data.id });
      if (send && wa) await Linking.openURL(whatsappHref(who.phone, message())!).catch(() => toast(t('lead.cannotOpen')));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (done)
    return (
      <View style={{ flex: 1, backgroundColor: color }}>
        <LightBar />
        <Glow color={color} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, gap: 8 }}>
          <Rise style={{ alignItems: 'center', gap: 8 }}>
            <View>
              <Portrait photo={photo} name={called} size={128} />
              <View style={{ position: 'absolute', bottom: 0, end: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="check" size={24} color={c.whatsapp} />
              </View>
            </View>
            <Text weight="bold" accessibilityRole="header" accessibilityLiveRegion="polite" testID="moment-done" style={{ color: '#FFFFFF', fontSize: 25, lineHeight: 37, textAlign: 'center', marginTop: 14 }}>
              {t('moment.done', { name: called || ltr(name) })}
            </Text>
            {[here ? t('moment.doneAt', { place: here }) : null, following && plan.data ? t('moment.doneFollow', { when: date(reminderAt('tomorrow', new Date(Date.now() + (plan.data.steps[0]!.days - 1) * 86_400_000)), { weekday: 'long' }) }) : reminder ? t('moment.doneRemind', { when: date(reminderAt(reminder), { weekday: 'long', hour: 'numeric', minute: '2-digit' }) }) : null, done.id ? null : t('moment.doneOffline')].filter(Boolean).map((x) => (
              <Text key={x} style={{ color: '#FFFFFF', opacity: 0.92, textAlign: 'center' }}>
                {x}
              </Text>
            ))}
          </Rise>
        </View>
        <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(bottom, 16) + 10, gap: 10 }}>
          <Button label={t(source === 'card_scan' ? 'moment.nextScan' : 'moment.nextAdd')} icon={source === 'card_scan' ? 'scan' : 'plus'} kind="white" onPress={onNext} testID="moment-next" />
          <Row gap={10}>
            {done.id ? <Button label={t('moment.open')} kind="glass" onPress={() => router.replace(`/lead/${done.id}`)} style={{ flex: 1 }} testID="moment-open" /> : null}
            <Button label={t('moment.finish')} kind="glass" onPress={onLeave} style={{ flex: 1 }} testID="moment-finish" />
          </Row>
        </View>
      </View>
    );

  const lines = [[who.title, who.company].map((x) => x.trim()).filter((x) => x && x !== name).join(currentLang() === 'ar' ? '، ' : ', '), [who.phone.trim(), who.email.trim()].filter((x) => x && x !== name).map(ltr).join(' · ')].filter(Boolean);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.surface }}>
      <LightBar />
      <ScrollView ref={scroll} onScroll={(e) => (at.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={64} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ backgroundColor: color, overflow: 'hidden', paddingTop: Math.max(top, 12) + 6, paddingHorizontal: 16, paddingBottom: LAP + 18, gap: 14 }}>
          <Glow color={color} />
          <Row style={{ justifyContent: 'space-between' }}>
            <GlassButton icon="x" label={t('common.close')} onPress={onLeave} testID="moment-close" />
            {!typing && <GlassButton icon={writing ? 'check' : 'pen'} word={t(writing ? 'moment.finish' : 'lead.edit')} label={t('moment.edit')} onPress={() => setWriting(!writing)} testID="moment-edit" />}
          </Row>
          <Row gap={16} style={{ paddingHorizontal: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('moment.addPhoto')} onPress={askPhoto} testID="moment-photo">
              <Portrait photo={photo} name={called} size={82} />
              <View style={{ position: 'absolute', bottom: -3, end: -3, width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>{sending ? <ActivityIndicator size="small" color={color} /> : <Icon name="camera" size={17} color="#10141C" />}</View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('moment.edit')} disabled={typing} onPress={() => setWriting(true)} style={{ flex: 1, minWidth: 0 }}>
              <Text weight="bold" numberOfLines={2} accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 23, lineHeight: 34 }}>
                {called || (name ? ltr(name) : t('moment.someone'))}
              </Text>
              {lines.map((x) => (
                <Text key={x} size="sm" numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.92 }}>
                  {x}
                </Text>
              ))}
            </Pressable>
          </Row>
        </View>

        <OnTile.Provider value>
          <View style={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.surface, paddingHorizontal: 20, paddingTop: 22, gap: 24 }}>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            {kept ? (
              <Press onPress={() => router.replace(`/lead/${kept.id}`)} testID="moment-kept" style={{ backgroundColor: c.warningSoft, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 12 }}>
                <Row gap={11}>
                  <Icon name="users" size={20} color={c.warning} />
                  <Text weight="medium" style={{ flex: 1, color: c.warning }}>
                    {t('moment.kept', { name: kept.name || kept.phone || kept.email })}
                  </Text>
                  <Text weight="semibold" style={{ color: c.warning }}>
                    {t('moment.see')}
                  </Text>
                </Row>
              </Press>
            ) : null}
            {writing ? (
              <View style={{ gap: 10 }}>
                {over}
                <Field label={t('add.name')} value={who.name} onChangeText={set('name')} autoComplete="name" testID="moment-name" />
                <Field label={t('add.phone')} value={who.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" testID="moment-phone" />
                {more || !typing ? (
                  <>
                    <Field label={t('add.company')} value={who.company} onChangeText={set('company')} testID="moment-company" />
                    <Field label={t('add.jobTitle')} value={who.title} onChangeText={set('title')} />
                    <Field label={t('add.email')} value={who.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="moment-email" />
                    {who.website ? <Field label={t('scan.website')} value={who.website} onChangeText={set('website')} autoCapitalize="none" style={{ textAlign: 'left' }} /> : null}
                  </>
                ) : (
                  <Button label={t('add.more')} icon="plus" kind="ghost" small onPress={() => setMore(true)} testID="moment-more" style={{ alignSelf: 'flex-start', marginVertical: -4 }} />
                )}
              </View>
            ) : null}

            <Part title={t('moment.where')}>
              {places.length ? (
                <Row gap={8} style={{ flexWrap: 'wrap' }}>
                  {places.map((p, i) => (
                    <Word key={p} on={!elsewhere && here === p} onPick={() => (tick(), setElsewhere(false), setPlace(here === p ? '' : p))} testID={`moment-place-${i}`}>
                      {p}
                    </Word>
                  ))}
                  <Word on={elsewhere} onPick={() => (tick(), setElsewhere(true), setPlace(''))} testID="moment-elsewhere">
                    {t('moment.elsewhere')}
                  </Word>
                </Row>
              ) : null}
              {elsewhere || !places.length ? <Field label={t('moment.whereField')} value={place ?? ''} onChangeText={setPlace} maxLength={120} autoFocus={elsewhere} testID="moment-where" /> : null}
            </Part>

            <Part title={t('moment.interest')}>
              <Row gap={8}>
                {WARMTHS.map((w) => {
                  const on = warmth === w.key;
                  const ink = on ? c.onMain : c.ink;
                  return (
                    <Pressable key={w.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => (tick(), setWarmth(w.key))} testID={`moment-${w.key}`} style={({ pressed }) => ({ flex: 1, minHeight: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? c.main : pressed ? c.elevated : c.canvas })}>
                      <Icon name={w.icon} size={22} color={ink} />
                      <Text size="sm" weight="medium" numberOfLines={1} style={{ color: ink }}>
                        {t(`moment.${w.key}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </Row>
            </Part>

            <Part title={t('moment.note')}>
              <Field label={t('moment.noteHint')} value={note} onChangeText={setNote} multiline maxLength={700} style={{ minHeight: 78, textAlignVertical: 'top' }} testID="moment-note" />
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {QUICK.map((k) => {
                  const words = t(`moment.quick.${k}`);
                  const on = note.includes(words);
                  return (
                    <Word key={k} on={on} onPick={() => (tick(), setNote((n) => (on ? without(n, words) : [n.trim(), words].filter(Boolean).join('\n'))))} testID={`moment-quick-${k}`}>
                      {words}
                    </Word>
                  );
                })}
              </Row>
            </Part>

            {reachable && plan.data ? (
              <Row gap={13} style={{ borderRadius: 20, padding: 14, backgroundColor: follow ? c.successSoft : c.canvas }}>
                <Mark icon="send" size={42} />
                <Pressable accessible={false} onPress={() => (tick(), setFollow(!follow))} style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="semibold">{t('moment.follow')}</Text>
                  <Text size="sm" tone="muted">
                    {t('moment.followBody', { days: listed(plan.data.steps.map((s) => String(s.days))) })}
                  </Text>
                </Pressable>
                <Toggle value={follow} onChange={setFollow} label={t('moment.follow')} testID="moment-follow" />
              </Row>
            ) : null}
            {following ? null : (
            <Part title={t(reachable && plan.data ? 'moment.orRemind' : 'moment.remind')}>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {([...REMINDERS, null] as const).map((r) => (
                  <Word key={r ?? 'none'} on={reminder === r} onPick={() => (tick(), setRemind(r))} testID={`moment-remind-${r ?? 'none'}`}>
                    {t(`moment.${r ?? 'none'}`)}
                  </Word>
                ))}
              </Row>
            </Part>
            )}
          </View>
        </OnTile.Provider>
      </ScrollView>
      {/* Always at hand, however far down the page is. */}
      <Row gap={10} style={{ backgroundColor: c.bar, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(bottom, 12) + 2, boxShadow: FLOAT }}>
        {wa ? <Button label={t('moment.saveSend')} icon="whatsapp" kind="whatsapp" onPress={() => void save(true)} busy={busy === 'send'} disabled={!enough(who) || !!busy} style={{ flex: 1 }} testID="moment-send" /> : null}
        <Button label={t(wa ? 'moment.saveOnly' : 'moment.save')} kind={wa ? 'secondary' : 'primary'} onPress={() => void save(false)} busy={busy === 'save'} disabled={!enough(who) || !!busy} style={wa ? undefined : { flex: 1 }} testID="moment-save" />
      </Row>
    </KeyboardAvoidingView>
  );
}

/** The buttons under the page, which stand on the keyboard while something is written. */
const BAR = 80;
/** How far the page climbs over their colour. */
const LAP = 28;

/** "1, 3 and 7", as it is said. */
const listed = (items: string[]) => (items.length < 2 ? items.join('') : currentLang() === 'ar' ? items.join(' و') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

const without = (note: string, words: string) =>
  note
    .split('\n')
    .map((l) => l.replace(words, '').trim())
    .filter(Boolean)
    .join('\n');

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 11 }}>
      <Text weight="semibold" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Their photo in a ring, or their initials until there is one. */
function Portrait({ photo, name, size }: { photo: string | null; name: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.18)', borderWidth: photo ? 3 : 1, borderColor: photo ? '#FFFFFF' : 'rgba(255, 255, 255, 0.35)', alignItems: 'center', justifyContent: 'center' }}>
      {photo ? (
        <Image source={{ uri: photo }} accessibilityIgnoresInvertColors style={{ width: '100%', height: '100%' }} />
      ) : name ? (
        <Text weight="bold" allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: size * 0.36, lineHeight: size * 0.56 }}>
          {initialsOf(name)}
        </Text>
      ) : (
        <Icon name="user" size={size * 0.46} color="#FFFFFF" />
      )}
    </View>
  );
}
