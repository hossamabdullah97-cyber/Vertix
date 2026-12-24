import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { currentLang } from '@/lib/i18n';
import { Button, Card, Divider, Field, Ghost, Notice, Segmented, Text, ToggleRow } from '../ui';
import { CODE, eventLabel, iso, LTR, PickOne, Section, Steps, type Said } from './shared';

type Lang = 'en' | 'ar';
interface Settings {
  events: string[];
  lang: Lang;
  available: string[];
}
interface Chat {
  id: string;
  title: string;
  type: string;
}
const EVENTS = ['lead.created', 'meeting.requested', 'quote.requested', 'contact.saved', 'nfc.tapped', 'member.added'];

/** What the channel is told, and in which language. */
function What({ available, events, lang, disabled, onEvents, onLang }: { available: string[]; events: string[]; lang: Lang; disabled?: boolean; onEvents: (e: string[]) => void; onLang: (l: Lang) => void }) {
  const { t } = useTranslation('integrations');
  return (
    <>
      <Section title={t('apps.channel.events')}>
        <Card>
          {available.map((e, i) => (
            <View key={e}>
              {i > 0 && <Divider />}
              <ToggleRow title={eventLabel(t, e)} value={events.includes(e)} disabled={disabled} onChange={(on) => onEvents(on ? [...events, e] : events.filter((x) => x !== e))} testID={`channel-${e}`} />
            </View>
          ))}
        </Card>
      </Section>
      <Section title={t('apps.channel.lang')}>
        <View pointerEvents={disabled ? 'none' : 'auto'}>
          <Segmented<Lang> value={lang} onChange={onLang} options={(['ar', 'en'] as const).map((l) => ({ value: l, label: t(`apps.channel.langs.${l}`) }))} />
        </View>
      </Section>
    </>
  );
}

/** Joining Telegram (a bot and one of its chats) or Teams (a Workflows link). */
export function ChannelSetup({ app, name, onDone }: { app: string; name: string; onDone: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const telegram = app === 'telegram';
  const [token, setToken] = useState('');
  const [bot, setBot] = useState<string | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatId, setChatId] = useState('');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<string[]>(['lead.created']);
  const [lang, setLang] = useState<Lang>(currentLang() === 'ar' ? 'ar' : 'en');
  const [available, setAvailable] = useState(EVENTS);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Settings>(`/integrations/${app}/channel`).then((s) => setAvailable(s.available), () => undefined);
  }, [app]);

  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const find = () =>
    run('chats', async () => {
      const r = await api<{ bot: string; chats: Chat[] }>('/integrations/telegram/chats', { method: 'POST', json: { botToken: token.trim() } });
      setBot(r.bot);
      setChats(r.chats);
      setChatId((id) => (r.chats.some((x) => x.id === id) ? id : (r.chats[0]?.id ?? '')));
    });
  const connect = () =>
    run('connect', async () => {
      await api(`/integrations/${app}/channel`, { method: 'PUT', json: telegram ? { botToken: token.trim(), chatId, chatTitle: chats.find((x) => x.id === chatId)?.title, lang, events } : { url: url.trim(), lang, events } });
      await onDone();
    });
  const last = (ready: boolean) => (
    <>
      <What available={available} events={events} lang={lang} onEvents={setEvents} onLang={setLang} />
      <Button label={t('apps.channel.connect')} icon="send" busy={busy === 'connect'} disabled={!ready || !events.length || !!busy} onPress={() => void connect()} testID="channel-connect" />
    </>
  );

  return (
    <Section title={t('apps.channel.setUp', { name })}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Steps steps={(telegram ? ['telegram.step1', 'telegram.step2'] : ['teams.step1', 'teams.step2', 'teams.step3']).map((k) => t(`apps.channel.${k}`))} />
      {telegram ? (
        <>
          <Button small kind="secondary" icon="external-link" label={t('apps.channel.telegram.openBotFather')} onPress={() => void Linking.openURL('https://t.me/BotFather')} />
          <Field label={t('apps.channel.telegram.token')} hint={t('apps.channel.telegram.tokenHint')} value={token} onChangeText={setToken} placeholder="123456789:AA…" {...CODE} style={LTR} testID="telegram-token" />
          <Button kind="secondary" label={t(bot ? 'apps.channel.telegram.refresh' : 'apps.channel.telegram.check')} busy={busy === 'chats'} disabled={!token.trim() || !!busy} onPress={() => void find()} testID="telegram-check" />
          {bot !== null ? (
            <>
              <Text>{t('apps.channel.telegram.addBot', { bot: iso(`@${bot}`) })}</Text>
              {chats.length ? (
                <>
                  <Section title={t('apps.channel.telegram.chat')}>
                    <PickOne value={chatId} onPick={setChatId} items={chats.map((x) => ({ id: x.id, name: x.title, note: t(`apps.channel.telegram.types.${x.type}`, { defaultValue: x.type }) }))} />
                  </Section>
                  {last(!!chatId)}
                </>
              ) : (
                <Notice>{t('apps.channel.telegram.noChats')}</Notice>
              )}
            </>
          ) : null}
        </>
      ) : (
        <>
          <Field label={t('apps.channel.teams.url')} hint={t('apps.channel.teams.urlHint')} value={url} onChangeText={setUrl} keyboardType="url" placeholder="https://…" {...CODE} style={LTR} testID="teams-url" />
          {last(!!url.trim())}
        </>
      )}
    </Section>
  );
}

/** A joined channel: what it is told, in which language, and a message to try it. */
export function ChannelSettings({ app, manage, onChange }: { app: string; manage: boolean; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  const fail = (e: unknown) => setSaid({ tone: 'danger', text: (e as Error).message });
  useEffect(() => {
    api<Settings>(`/integrations/${app}/channel`).then(setS, fail);
  }, [app]);
  async function save(change: Partial<Settings>) {
    const before = s;
    setS((x) => x && { ...x, ...change });
    setSaid(null);
    try {
      setS(await api<Settings>(`/integrations/${app}/channel`, { method: 'PATCH', json: change }));
    } catch (e) {
      setS(before);
      fail(e);
    }
  }
  async function test() {
    setBusy(true);
    setSaid(null);
    try {
      setS(await api<Settings>(`/integrations/${app}/channel/test`, { method: 'POST' }));
      setSaid({ tone: 'success', text: t('apps.channel.testSent') });
      await onChange();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      {s ? <What available={s.available} events={s.events} lang={s.lang} disabled={!manage} onEvents={(events) => void save({ events })} onLang={(lang) => void save({ lang })} /> : said ? null : <Ghost height={200} />}
      {s && manage ? <Button kind="secondary" icon="send" label={t('apps.channel.test')} busy={busy} onPress={() => void test()} testID="channel-test" /> : null}
    </>
  );
}
