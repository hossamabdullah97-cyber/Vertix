import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Quiet, Word } from '@/components/studio/parts';
import { Mark } from '@/components/Setting';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Empty, ListItem, Loading, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { number } from '@/lib/format';
import { buzz } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { leadsFile, leadsInFile, sendLeads, type Duplicates } from '@/lib/lead-file';
import { useLeads } from '@/lib/leads';
import { saveFile } from '@/lib/save-file';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { canPickFiles, pickSheet } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import type { Stage } from '@/web/crm';
import { leadsTemplateCsv, type ParsedLead } from '@/web/import-leads';
import { can } from '@/web/permissions';
import { LEAD_IMPORT_MAX, type CustomFieldDef, type ImportRowResult } from '@/web/shared';

type Step =
  | { at: 'start' }
  | { at: 'checking'; file: string }
  | { at: 'look'; file: string; leads: ParsedLead[]; tooMany: boolean; said: Map<number, ImportRowResult> }
  | { at: 'sending'; done: number; total: number }
  | { at: 'done'; created: number; filled: number; skipped: number };
/** As many rows as are looked over on a phone; the rest are counted. */
const SHOWN = 60;
const CSV = 'text/csv;charset=utf-8';

/** Leads in from an Excel or CSV file, looked over first, and out to one (apps/web/components/crm/ImportLeads.tsx). */
export default function ImportLeads() {
  const { t } = useTranslation('crm');
  const c = useColors();
  const { me } = useSession();
  const leads = useLeads();
  const stages = useApi<Stage[]>('/leads/stages');
  const fields = useApi<CustomFieldDef[]>('/leads/fields');
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [mode, setMode] = useState<Duplicates>('skip');
  const [error, setError] = useState<string | null>(null);
  const count = leads.data?.length ?? 0;

  async function check(file: string, rows: ParsedLead[], tooMany: boolean, how: Duplicates) {
    setStep({ at: 'checking', file });
    try {
      const r = await sendLeads(rows, how, true);
      setStep({ at: 'look', file, leads: rows, tooMany, said: new Map(r.rows.map((x) => [x.line, x])) });
    } catch (e) {
      setError((e as Error).message || t('import.errors.send'));
      setStep({ at: 'start' });
    }
  }
  async function pick() {
    setError(null);
    try {
      const file = await pickSheet();
      if (!file) return;
      const found = await leadsInFile(file, stages.data ?? [], fields.data ?? []);
      if (typeof found === 'string') return setError(t(`import.errors.${found}`));
      await check(file.name, found.leads, found.tooMany, mode);
    } catch {
      setError(t('import.errors.read'));
    }
  }
  async function send() {
    if (step.at !== 'look') return;
    const { leads: rows, file, tooMany } = step;
    const total = rows.filter((l) => !l.problem).length;
    setError(null);
    setStep({ at: 'sending', done: 0, total });
    try {
      const r = await sendLeads(rows, mode, false, (done) => setStep({ at: 'sending', done, total }));
      setStep({ at: 'done', created: r.created, filled: r.filled, skipped: r.duplicates + r.invalid + rows.length - total });
      buzz('done');
    } catch (e) {
      // What was sent is in; looked over again, it shows as already here.
      setError(t('import.errors.partway', { reason: (e as Error).message }));
      await check(file, rows, tooMany, mode);
    }
    void leads.refresh();
  }
  async function keep(name: string, text: string) {
    setError(null);
    try {
      if (await saveFile(name, text, CSV)) toast(t('translation:company.exported'));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const look = step.at === 'look' ? step : null;
  const how = (l: ParsedLead) => (l.problem ? 'invalid' : (look?.said.get(l.row.line)?.outcome ?? 'invalid'));
  const counts = useMemo(() => {
    const n = { create: 0, fill: 0, duplicate: 0, invalid: 0 };
    if (step.at === 'look') for (const l of step.leads) n[l.problem ? 'invalid' : (step.said.get(l.row.line)?.outcome ?? 'invalid')]++;
    return n;
  }, [step]);
  // Those with something wrong first, then what will change: what is worth looking at is on top.
  const ordered = look ? [...look.leads].sort((a, b) => rank(how(a), look.said.get(a.row.line)) - rank(how(b), look.said.get(b.row.line)) || a.row.line - b.row.line) : [];
  const coming = counts.create + counts.fill;
  const badge = (l: ParsedLead) => {
    const r = look?.said.get(l.row.line);
    if (l.problem || r?.outcome === 'invalid') return <Badge tone="warning" label={t(`import.problems.${l.problem ?? r?.problem ?? 'empty'}`)} />;
    return r ? <Badge tone={r.outcome === 'create' ? 'success' : r.outcome === 'fill' ? 'accent' : 'neutral'} label={t(`import.outcome.${r.outcome}`)} /> : null;
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('translation:tools.import') }} />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {step.at === 'start' ? (
        <>
          {can(me, 'leads', 'basic') ? (
            <Card style={{ gap: 14 }}>
              <Text size="lg" weight="semibold">
                {t('import.title')}
              </Text>
              <Text tone="muted">{t('import.subtitle')}</Text>
              {canPickFiles ? <Button label={t('import.pick')} icon="upload" onPress={() => void pick()} testID="import-pick" /> : <Notice tone="warning">{t('translation:tools.newerApp')}</Notice>}
              <Text size="sm" tone="faint">
                {t('translation:tools.upTo', { value: number(LEAD_IMPORT_MAX) })}
              </Text>
              <View style={{ gap: 6 }}>
                <Text weight="medium">{t('import.columnsTitle')}</Text>
                {(['who', 'others'] as const).map((k) => (
                  <Text key={k} size="sm" tone="muted">
                    {t(`import.columns.${k}`)}
                  </Text>
                ))}
              </View>
              <Quiet label={t('import.template')} onPress={() => void keep(currentLang() === 'ar' ? 'عملاء-vertex.csv' : 'vertex-leads.csv', leadsTemplateCsv(currentLang()))} testID="import-template" />
            </Card>
          ) : null}
          {!count && leads.data && !can(me, 'leads', 'basic') ? <Empty icon="people" title={t('translation:leads.empty')} body={t('translation:leads.emptyBody')} /> : null}
          {count > 0 ? (
            <Card padded={false}>
              <ListItem
                title={t('translation:tools.exportAll')}
                subtitle={t('translation:tools.exportBody', { count, value: number(count) })}
                leading={<Mark icon="download" />}
                onPress={() => {
                  const f = leadsFile(leads.data ?? [], stages.data ?? [], fields.data ?? [], (k, o) => t(k, o ?? {}) as string);
                  void keep(f.name, f.text);
                }}
                testID="leads-export"
              />
            </Card>
          ) : null}
        </>
      ) : null}

      {step.at === 'checking' ? (
        <View style={{ gap: 4 }}>
          <Loading />
          <Text tone="muted" style={{ textAlign: 'center' }}>
            {t('import.checking', { file: step.file })}
          </Text>
        </View>
      ) : null}

      {look ? (
        <>
          <Text tone="muted" numberOfLines={1}>
            {look.file}
          </Text>
          <Three items={[[t('import.counts.new'), coming], [t('import.counts.duplicates'), counts.duplicate + counts.fill], [t('import.counts.problems'), counts.invalid]]} />
          {look.tooMany ? <Notice tone="warning">{t('import.tooMany', { max: number(LEAD_IMPORT_MAX) })}</Notice> : null}
          {counts.duplicate + counts.fill > 0 ? (
            <Card style={{ gap: 10 }}>
              <Text weight="medium">{t('import.duplicates.title')}</Text>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {(['skip', 'fill'] as const).map((m) => (
                  <Word key={m} on={mode === m} onPick={() => (setMode(m), void check(look.file, look.leads, look.tooMany, m))} testID={`import-${m}`}>
                    {t(`import.duplicates.${m}`)}
                  </Word>
                ))}
              </Row>
              <Text size="sm" tone="muted">
                {t(`import.duplicates.${mode}Hint`)}
              </Text>
            </Card>
          ) : null}
          <SectionTitle>{t('import.rows')}</SectionTitle>
          <Card padded={false}>
            {ordered.slice(0, SHOWN).map((l) => {
              const r = l.row;
              return (
                <ListItem
                  key={r.line}
                  title={r.name || r.email || r.phone || r.company || '—'}
                  subtitle={[r.name ? r.email || r.phone : null, r.company, ...(look.said.get(r.line)?.notices ?? []).map((n) => t(`import.notices.${n}`))].filter(Boolean).join(' · ')}
                  trailing={badge(l)}
                  testID="import-row"
                />
              );
            })}
          </Card>
          {ordered.length > SHOWN ? (
            <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
              {t('import.more', { count: ordered.length - SHOWN, value: number(ordered.length - SHOWN) })}
            </Text>
          ) : null}
          <Button label={t('import.go', { count: coming, value: number(coming) })} disabled={!coming} onPress={() => void send()} testID="import-go" />
          <Button label={t('import.back')} kind="ghost" onPress={() => setStep({ at: 'start' })} />
        </>
      ) : null}

      {step.at === 'sending' ? (
        <Card style={{ gap: 12 }}>
          <Text>{t('import.importing', { done: number(step.done), total: number(step.total) })}</Text>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.canvas, overflow: 'hidden' }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${step.total ? (step.done / step.total) * 100 : 0}%` }} />
          </View>
        </Card>
      ) : null}

      {step.at === 'done' ? (
        <>
          <Text size="lg" weight="semibold" testID="import-done">
            {t('import.done.title')}
          </Text>
          <Three items={[[t('import.done.created'), step.created], [t('import.done.filled'), step.filled], [t('import.done.skipped'), step.skipped]]} />
          <Text tone="muted">{t('import.done.next')}</Text>
          <Button label={t('import.finish')} onPress={() => setStep({ at: 'start' })} testID="import-finish" />
        </>
      ) : null}
    </Screen>
  );
}

const rank = (outcome: string, r?: ImportRowResult) => (outcome === 'invalid' ? 0 : r?.notices?.length ? 1 : outcome === 'duplicate' ? 3 : 2);

function Three({ items }: { items: [string, number][] }) {
  return (
    <Row gap={10}>
      {items.map(([label, n]) => (
        <Card key={label} style={{ flex: 1, paddingVertical: 13, paddingHorizontal: 12 }}>
          <Text size="xl" weight="bold">
            {number(n)}
          </Text>
          <Text size="xs" tone="muted">
            {label}
          </Text>
        </Card>
      ))}
    </Row>
  );
}
