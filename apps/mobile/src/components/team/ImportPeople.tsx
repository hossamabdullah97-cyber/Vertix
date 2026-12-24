import { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { MAX_ROWS, peopleInFile, peopleInText, type People, type PeopleProblem } from '@/lib/people-file';
import { saveFile } from '@/lib/save-file';
import { canPickFiles } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { templateCsv } from '@/web/import-members';
import { Quiet } from '../studio/parts';
import { VerifyEmail } from '../VerifyEmail';
import { Badge, Button, Card, Divider, Field, ListItem, Notice, Row, SectionTitle, Sheet, Text, ToggleRow } from '../ui';

interface Result {
  row: number;
  email: string;
  status: 'invited' | 'added' | 'member' | 'duplicate' | 'failed';
  card: 'created' | 'exists' | 'failed' | 'skipped';
  reason?: string;
  code?: 'plan-limit';
  emailSent?: boolean;
}
interface Usage {
  limits: { members: number | null };
  usage: { members: number };
}
const SHEETS = ['text/csv', 'text/comma-separated-values', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
/** As many rows as are looked over on a phone; the rest are counted. */
const SHOWN = 60;

/** A whole team at once: from an Excel or CSV file on the phone, or addresses pasted, looked over before anyone is invited. */
export function ImportPeople({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<unknown> }) {
  const { t } = useTranslation('teams');
  const plan = useApi<Usage>(open ? '/billing/subscription' : null);
  const [pasted, setPasted] = useState('');
  const [people, setPeople] = useState<(People & { from: string }) | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [cards, setCards] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    onClose();
    setPeople(null);
    setResults(null);
    setPasted('');
    setError(null);
  };
  const look = (found: People | PeopleProblem, from: string) => (typeof found === 'string' ? setError(t(`import.errors.${found}`)) : setPeople({ ...found, from }));

  async function pick() {
    setError(null);
    try {
      // Loaded only where it is there: loading it is what fails on an older build.
      const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
      const got = await DocumentPicker.getDocumentAsync({ type: Platform.OS === 'web' ? ['.xlsx', '.csv'] : SHEETS, copyToCacheDirectory: true });
      const f = got.canceled ? null : got.assets[0];
      if (!f) return;
      const { File } = f.file ? { File: null } : (require('expo-file-system') as typeof import('expo-file-system'));
      const file = f.file ?? new File!(f.uri);
      look(await peopleInFile(f.name, () => file.arrayBuffer(), () => file.text()), f.name);
    } catch {
      setError(t('import.errors.read'));
    }
  }
  async function send() {
    if (!people) return;
    setBusy(true);
    setError(null);
    try {
      const rows = people.rows.filter((r) => !r.problem).map(({ email, role, name, title, phone, team }) => ({ email, role, ...(name && { name }), ...(title && { title }), ...(phone && { phone }), ...(team && { team }) }));
      setResults((await api<{ results: Result[] }>('/orgs/members/import', { method: 'POST', json: { createCards: cards, lang: currentLang(), rows } })).results);
      await onDone();
    } catch (e) {
      setError((e as Error).message || t('import.errors.send'));
    } finally {
      setBusy(false);
    }
  }

  const ready = people?.rows.filter((r) => !r.problem).length ?? 0;
  const skipped = (people?.rows.length ?? 0) - ready;
  const limit = plan.data?.limits.members ?? null;
  const room = limit === null ? null : Math.max(0, limit - (plan.data?.usage.members ?? 0));

  return (
    <Sheet visible={open} title={t('import.title')} onClose={close} closeLabel={t('actions.close')}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {results ? (
        <Outcome results={results} onClose={close} />
      ) : people ? (
        <>
          <Text tone="muted">{[people.from, t('import.ready', { count: ready, value: number(ready) }), skipped ? t('import.skipped', { count: skipped, value: number(skipped) }) : ''].filter(Boolean).join(' · ')}</Text>
          {people.tooMany ? <Notice tone="warning">{t('import.tooMany', { max: number(MAX_ROWS) })}</Notice> : null}
          {room !== null && ready > room ? (
            <Notice tone="warning">
              {room ? t('import.planRoom', { count: room, value: number(room) }) : t('import.planFull')}
            </Notice>
          ) : null}
          <Card>
            <ToggleRow title={t('import.createCards')} hint={t('import.createCardsHint')} value={cards} onChange={setCards} testID="import-cards" />
          </Card>
          <Card padded={false}>
            {people.rows.slice(0, SHOWN).map((r, i) => (
              <View key={r.line}>
                {i > 0 && <Divider />}
                <ListItem title={r.name || r.email || '—'} subtitle={[r.name ? r.email || t('import.noEmail') : '', r.title, r.team].filter(Boolean).join(' · ')} trailing={<Badge label={r.problem ? t(`import.problems.${r.problem}`) : t(`roles.${r.role}.name`)} tone={r.problem ? 'warning' : 'neutral'} />} testID="import-row" />
              </View>
            ))}
          </Card>
          {people.rows.length > SHOWN ? (
            <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
              {t('translation:company.moreRows', { count: people.rows.length - SHOWN, value: number(people.rows.length - SHOWN) })}
            </Text>
          ) : null}
          <VerifyEmail />
          <Button label={t('import.send', { count: ready, value: number(ready) })} icon="send" busy={busy} disabled={!ready} onPress={() => void send()} testID="import-send" />
          <Button label={t('import.back')} kind="secondary" disabled={busy} onPress={() => (setPeople(null), setError(null))} />
        </>
      ) : (
        <>
          <Text tone="muted">{t('import.subtitle')}</Text>
          {canPickFiles ? (
            <Card style={{ gap: 12 }}>
              <Button label={t('import.pick')} icon="upload" onPress={() => void pick()} testID="import-pick" />
              <Text size="sm" tone="muted">
                {t('translation:company.importHint', { max: number(MAX_ROWS) })}
              </Text>
              <Quiet label={t('import.template')} onPress={() => void saveFile(currentLang() === 'ar' ? 'فريق-vertex.csv' : 'vertex-team.csv', templateCsv(currentLang() === 'ar' ? 'ar' : 'en'), 'text/csv').catch((e: Error) => setError(e.message))} testID="import-template" />
            </Card>
          ) : null}
          <SectionTitle>{t('translation:company.paste')}</SectionTitle>
          <Card style={{ gap: 12 }}>
            <Field label={t('translation:company.pasteLabel')} value={pasted} onChangeText={setPasted} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 130, textAlignVertical: 'top' }} testID="import-text" />
            <Text size="sm" tone="muted">
              {t('translation:company.pasteHint')}
            </Text>
            <Button label={t('translation:company.pasteLook')} kind="secondary" disabled={!pasted.trim()} onPress={() => {
                setError(null);
                const found = peopleInText(pasted);
                if (typeof found === 'string') setError(t('translation:company.pasteNone'));
                else look(found, t('translation:company.pasted'));
              }} testID="import-look" />
          </Card>
          <SectionTitle>{t('import.columnsTitle')}</SectionTitle>
          <Text size="sm" tone="muted">
            {[`${t('import.columns.email')} (${t('import.required')})`, t('import.columns.others'), t('import.columns.role')].join('\n')}
          </Text>
        </>
      )}
    </Sheet>
  );
}

function Outcome({ results, onClose }: { results: Result[]; onClose: () => void }) {
  const { t } = useTranslation('teams');
  const joined = results.filter((r) => r.status === 'invited' || r.status === 'added').length;
  const already = results.filter((r) => r.status === 'member').length;
  const nobody = !joined && !already;
  const problems = results.filter((r) => r.status === 'failed' || r.status === 'duplicate' || r.card === 'failed' || r.emailSent === false);
  const reason = (r: Result) => (r.code === 'plan-limit' ? t('import.done.planLimit') : (r.reason ?? ''));
  const why = (r: Result) => (r.status === 'duplicate' ? t('import.problems.duplicate') : r.status === 'failed' ? t('import.done.notInvited', { reason: reason(r) }) : r.card === 'failed' ? t('import.done.noCard', { reason: reason(r) }) : t('import.done.emailFailed'));
  const figures = [
    { key: 'invited', value: joined },
    { key: 'cards', value: results.filter((r) => r.card === 'created').length },
    { key: 'already', value: already },
  ];
  return (
    <>
      <Notice tone={nobody ? 'warning' : 'success'}>{t(nobody ? 'import.done.nobody' : 'import.done.title')}</Notice>
      <Card>
        <Row gap={0} align="flex-start">
          {figures.map((f) => (
            <View key={f.key} style={{ flex: 1 }} testID={`import-${f.key}`}>
              <Text size="xl" weight="bold">
                {number(f.value)}
              </Text>
              <Text size="sm" tone="muted">
                {t(`import.done.${f.key}`)}
              </Text>
            </View>
          ))}
        </Row>
      </Card>
      {!nobody ? <Text tone="muted">{t('import.done.next')}</Text> : null}
      {problems.length ? (
        <>
          <SectionTitle>{t('import.done.problems', { count: problems.length, value: number(problems.length) })}</SectionTitle>
          <Card padded={false}>
            {problems.slice(0, SHOWN).map((r, i) => (
              <View key={`${r.row}-${r.email}`}>
                {i > 0 && <Divider />}
                <ListItem title={r.email} subtitle={why(r)} subtitleLines={3} />
              </View>
            ))}
          </Card>
          {problems.some((r) => r.code === 'plan-limit') ? <Button label={t('import.upgrade')} kind="secondary" onPress={() => (onClose(), router.push('/billing'))} /> : null}
        </>
      ) : null}
      <Button label={t('import.finish')} onPress={onClose} testID="import-finish" />
    </>
  );
}
