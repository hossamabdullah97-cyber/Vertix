import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Mark } from '@/components/Setting';
import { Choice } from '@/components/studio/parts';
import { Badge, Button, Card, Divider, Empty, Field, ListItem, Notice, Screen, SearchField, SectionTitle, Sheet, Text } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { date } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { article, articleCount, articlesIn, HELP, HELP_ARTICLES, HELP_CATEGORIES, searchHelp, type HelpArticle, type HelpCategory } from '@/web/help';

const ICON: Record<HelpCategory, string> = { start: 'sparkle', cards: 'id-card', sharing: 'nfc', leads: 'people', team: 'users', integrations: 'layers', billing: 'wallet', account: 'shield' };
const TOPICS = ['account', 'billing', 'cards', 'leads', 'chips', 'team', 'integrations', 'bug', 'other'] as const;
interface Asked {
  id: string;
  ref: string;
  subject: string;
  status: string;
  createdAt: string;
}

/** Help: the website's own articles, searched or browsed, and writing to a person. */
export default function Help() {
  const lang = currentLang();
  const { ui, categories } = HELP[lang];
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<HelpCategory | null>(null);
  // Asked for from an article that did not help.
  const { write } = useLocalSearchParams<{ write?: string }>();
  const [writing, setWriting] = useState(!!write);
  const asked = useApi<Asked[]>('/support/requests');
  const found = useMemo(() => (q.trim() ? searchHelp(lang, q) : topic ? articlesIn(lang, topic) : null), [lang, q, topic]);
  const popular = HELP_ARTICLES.filter((a) => a.popular).map((a) => article(lang, a.slug)!);
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: ui.title }} />
      <SearchField value={q} onChange={setQ} label={ui.search} testID="help-search" />
      {found ? (
        found.length ? (
          <>
            {topic && !q.trim() ? <SectionTitle>{categories[topic].title}</SectionTitle> : null}
            <Articles list={found} />
            {topic && !q.trim() ? <Button label={ui.back} kind="secondary" onPress={() => setTopic(null)} /> : null}
          </>
        ) : (
          <Empty icon="search" title={ui.noResults.replace('{{q}}', q.trim())} body={ui.noResultsHint} />
        )
      ) : (
        <>
          <SectionTitle>{ui.popular}</SectionTitle>
          <Articles list={popular} />
          <SectionTitle>{ui.browse}</SectionTitle>
          <Card padded={false}>
            {HELP_CATEGORIES.map((k, i) => (
              <View key={k.id}>
                {i > 0 && <Divider />}
                <ListItem title={categories[k.id].title} subtitle={articleCount(lang, articlesIn(lang, k.id).length)} leading={<Mark icon={ICON[k.id]} />} onPress={() => setTopic(k.id)} testID={`help-${k.id}`} />
              </View>
            ))}
          </Card>
        </>
      )}
      <Card style={{ gap: 10 }}>
        <Text weight="semibold">{ui.contactTitle}</Text>
        <Text tone="muted">{ui.contactBody}</Text>
        <Button label={ui.contact} icon="message" onPress={() => setWriting(true)} testID="help-contact" />
      </Card>
      {asked.data?.length ? (
        <>
          <SectionTitle>{ui.yourRequests}</SectionTitle>
          <Card padded={false}>
            {asked.data.map((r, i) => (
              <View key={r.id}>
                {i > 0 && <Divider />}
                <ListItem title={r.subject} subtitle={`${r.ref} · ${date(r.createdAt)}`} trailing={<Badge label={r.status === 'OPEN' ? ui.open : ui.closed} tone={r.status === 'OPEN' ? 'warning' : 'success'} />} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Contact open={writing} onClose={() => setWriting(false)} onSent={asked.refresh} />
    </Screen>
  );
}

export function Articles({ list }: { list: HelpArticle[] }) {
  return (
    <Card padded={false}>
      {list.map((a, i) => (
        <View key={a.slug}>
          {i > 0 && <Divider />}
          <ListItem title={a.title} subtitle={a.summary} subtitleLines={2} onPress={() => router.push(`/help/${a.slug}`)} testID="help-article" />
        </View>
      ))}
    </Card>
  );
}

/** Writing to the people who run the service; they answer by email. */
function Contact({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: () => void }) {
  const lang = currentLang();
  const { ui } = HELP[lang];
  const { me } = useSession();
  const [topic, setTopic] = useState<string>('other');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ref, setRef] = useState<string | null>(null);
  const close = () => {
    setRef(null);
    setError(null);
    onClose();
  };
  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Asked>('/support/requests', { method: 'POST', json: { topic, subject: subject.trim(), message: message.trim(), page: `app:${Platform.OS}`, lang } });
      setRef(r.ref);
      setSubject('');
      setMessage('');
      onSent();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? ui.tooMany : ui.failed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet visible={open} title={ref ? ui.sentTitle : ui.formTitle} onClose={close} closeLabel={ui.close}>
      {ref ? (
        <>
          <Notice tone="success">{ui.sentBody.replace('{{ref}}', ref).replace('{{email}}', me?.email ?? '')}</Notice>
          <Button label={ui.close} onPress={close} />
        </>
      ) : (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 16 }}>
          <Text tone="muted">{ui.formSubtitle}</Text>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Choice label={ui.topic} value={topic} onChange={setTopic} options={TOPICS.map((k) => ({ value: k as string, label: ui.topics[k] }))} />
          <Field label={ui.subject} value={subject} onChangeText={setSubject} placeholder={ui.subjectPlaceholder} maxLength={160} testID="support-subject" />
          <Field label={ui.message} value={message} onChangeText={setMessage} placeholder={ui.messagePlaceholder} multiline maxLength={5000} style={{ minHeight: 150, textAlignVertical: 'top', paddingTop: 14 }} testID="support-message" />
          <Button label={ui.send} icon="send" busy={busy} disabled={subject.trim().length < 3 || message.trim().length < 10} onPress={() => void send()} testID="support-send" />
        </KeyboardAvoidingView>
      )}
    </Sheet>
  );
}
