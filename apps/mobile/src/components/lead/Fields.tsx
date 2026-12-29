import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { coerceFieldValue, CUSTOM_FIELD_TYPES, MAX_CUSTOM_FIELDS, type CustomFieldDef, type CustomFieldType, type CustomFieldValue } from '@/web/shared';
import { Choice, Quiet, Word } from '../studio/parts';
import { TimeField } from '../studio/TimeField';
import { Button, Card, Divider, Field, Icon, Notice, Row, SectionTitle, Sheet, Text, ToggleRow } from '../ui';

export type Values = Record<string, CustomFieldValue>;
const ICON: Record<CustomFieldType, string> = { TEXT: 'quote', NUMBER: 'gauge', DATE: 'calendar', SELECT: 'list', CHECKBOX: 'check', URL: 'link' };

/** The workspace's own fields on a lead, each kept as it is left. */
export function LeadFields({ values, onChange, canManage }: { values: Values | null | undefined; onChange: (id: string, v: CustomFieldValue | null) => void; canManage: boolean }) {
  const { t } = useTranslation('crm');
  const fields = useApi<CustomFieldDef[]>('/leads/fields');
  const [managing, setManaging] = useState(false);
  const list = fields.data ?? [];
  if (!list.length)
    return canManage ? (
      <View>
        <Button label={t('fields.add')} icon="plus" kind="ghost" onPress={() => setManaging(true)} testID="fields-manage" />
        <FieldsManager open={managing} fields={list} onChange={fields.refresh} onClose={() => setManaging(false)} />
      </View>
    ) : null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle action={canManage ? <Quiet label={t('fields.manage')} onPress={() => setManaging(true)} testID="fields-manage" /> : undefined}>{t('fields.title')}</SectionTitle>
      <Card style={{ gap: 14 }}>
        {list.map((f) => (
          <One key={f.id} field={f} value={values?.[f.id]} onChange={(v) => onChange(f.id, v)} />
        ))}
      </Card>
      <FieldsManager open={managing} fields={list} onChange={fields.refresh} onClose={() => setManaging(false)} />
    </View>
  );
}

function One({ field: f, value, onChange }: { field: CustomFieldDef; value: CustomFieldValue | undefined; onChange: (v: CustomFieldValue | null) => void }) {
  const { t } = useTranslation('crm');
  const shown = value === undefined || value === null ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(shown);
    setBad(false);
  }, [shown]);
  const commit = () => {
    if (draft === shown) return;
    const next = coerceFieldValue(f, draft);
    if (next === undefined) return setBad(true);
    setBad(false);
    onChange(next);
  };
  if (f.type === 'CHECKBOX') return <View style={{ marginHorizontal: -18, marginVertical: -8 }}><ToggleRow title={f.label} value={value === true} onChange={onChange} /></View>;
  if (f.type === 'SELECT') {
    // One whose option was since taken away still shows.
    const options = [...(shown && !f.options.includes(shown) ? [shown] : []), ...f.options];
    return <Choice label={f.label} value={shown} options={[{ value: '', label: t('fields.none') }, ...options.map((o) => ({ value: o, label: o }))]} onChange={(v) => onChange(v || null)} />;
  }
  if (f.type === 'DATE') return <TimeField kind="date" label={f.label} value={shown} onChange={(v) => onChange(v || null)} clear={t('fields.cancel')} placeholder={t('fields.none')} />;
  return (
    <View>
      <Field label={f.label} value={draft} onChangeText={setDraft} onEndEditing={commit} onBlur={commit} keyboardType={f.type === 'NUMBER' ? 'decimal-pad' : f.type === 'URL' ? 'url' : 'default'} autoCapitalize={f.type === 'URL' ? 'none' : 'sentences'} placeholder={t(`fields.placeholders.${f.type}`)} error={bad ? t(`fields.invalid.${f.type}`) : null} testID={`field-${f.label}`} />
      {f.type === 'URL' && shown ? <Quiet label={t('fields.open')} onPress={() => void Linking.openURL(shown)} /> : null}
    </View>
  );
}

/** "Retail, Real estate\nBanking" → one option per comma or line, each once. */
const optionsOf = (text: string) => [...new Map(text.split(/[\n,،]/).map((o) => o.trim()).filter(Boolean).map((o) => [o.toLowerCase(), o])).values()];

/** The workspace's fields: add one, rename it, its choices, its place, or take it away with its values. */
function FieldsManager({ open, fields, onChange, onClose }: { open: boolean; fields: CustomFieldDef[]; onChange: () => Promise<unknown>; onClose: () => void }) {
  const { t } = useTranslation('crm');
  const c = useColors();
  const [draft, setDraft] = useState<{ id?: string; label: string; type: CustomFieldType; options: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await onChange();
      setDraft(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, by: -1 | 1) => {
    const ids = fields.map((f) => f.id);
    [ids[i], ids[i + by]] = [ids[i + by]!, ids[i]!];
    void run(() => api('/leads/fields/order', { method: 'PUT', json: { ids } }));
  };
  const blank = { label: '', type: 'TEXT' as CustomFieldType, options: '' };
  const save = () => {
    if (!draft) return;
    const options = draft.type === 'SELECT' ? { options: optionsOf(draft.options) } : {};
    void run(() => (draft.id ? api(`/leads/fields/${draft.id}`, { method: 'PATCH', json: { label: draft.label.trim(), ...options } }) : api('/leads/fields', { method: 'POST', json: { label: draft.label.trim(), type: draft.type, options: [], ...options } })));
  };
  return (
    <Sheet visible={open} title={t('fields.manageTitle')} onClose={() => (draft ? setDraft(null) : onClose())} closeLabel={t('fields.close')}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {draft ? (
        <>
          <Field label={t('fields.label')} value={draft.label} onChangeText={(label) => setDraft({ ...draft, label })} placeholder={t('fields.labelPlaceholder')} testID="field-label" />
          {!draft.id && (
            <View style={{ gap: 9 }}>
              <Text size="sm" tone="muted">
                {t('fields.type')}
              </Text>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {CUSTOM_FIELD_TYPES.map((k) => (
                  <Word key={k} on={draft.type === k} onPick={() => setDraft({ ...draft, type: k })} testID={`field-type-${k}`}>
                    {t(`fields.types.${k}`)}
                  </Word>
                ))}
              </Row>
            </View>
          )}
          {draft.type === 'SELECT' && <Field label={t('fields.options')} value={draft.options} onChangeText={(options) => setDraft({ ...draft, options })} multiline placeholder={t('fields.optionsPlaceholder')} hint={t('fields.optionsHint')} style={{ minHeight: 120, textAlignVertical: 'top', paddingTop: 14 }} />}
          <Button label={t('fields.save')} onPress={save} busy={busy} disabled={!draft.label.trim() || (draft.type === 'SELECT' && !optionsOf(draft.options).length)} testID="field-save" />
          <Quiet label={t('fields.cancel')} tone="muted" onPress={() => setDraft(null)} />
        </>
      ) : (
        <>
          <Text tone="muted">{t(fields.length ? 'fields.manageSubtitle' : 'fields.emptyManager')}</Text>
          {fields.length > 0 && (
            <Card padded={false}>
              {fields.map((f, i) => (
                <View key={f.id}>
                  {i > 0 && <Divider />}
                  <Row gap={12} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                    <Icon name={ICON[f.type]} size={20} color={c.accentText} />
                    <Pressable style={{ flex: 1, minWidth: 0 }} accessibilityRole="button" onPress={() => setDraft({ id: f.id, label: f.label, type: f.type, options: f.options.join('\n') })}>
                      <Text weight="medium" numberOfLines={1}>
                        {f.label}
                      </Text>
                      <Text size="sm" tone="muted" numberOfLines={1}>
                        {t(`fields.types.${f.type}`)}
                      </Text>
                    </Pressable>
                    {i > 0 && (
                      <Pressable accessibilityRole="button" accessibilityLabel={t('fields.up', { label: f.label })} onPress={() => move(i, -1)} hitSlop={8} style={{ padding: 8 }}>
                        <Icon name="chevron-up" size={18} color={c.muted} />
                      </Pressable>
                    )}
                    <Pressable accessibilityRole="button" accessibilityLabel={t('fields.deleteNamed', { label: f.label })} onPress={() => void sure(t('fields.confirmDelete', { label: f.label }), t('compose.delete')).then((yes) => void (yes && run(() => api(`/leads/fields/${f.id}`, { method: 'DELETE' }))))} hitSlop={8} style={{ padding: 8 }}>
                      <Icon name="trash" size={18} color={c.danger} />
                    </Pressable>
                  </Row>
                </View>
              ))}
            </Card>
          )}
          {fields.length < MAX_CUSTOM_FIELDS ? <Button label={t('fields.newTitle')} icon="plus" onPress={() => setDraft(blank)} testID="field-new" /> : <Notice>{t('fields.full', { max: MAX_CUSTOM_FIELDS })}</Notice>}
        </>
      )}
    </Sheet>
  );
}
