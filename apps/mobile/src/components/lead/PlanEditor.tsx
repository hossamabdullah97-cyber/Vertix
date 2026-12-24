import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { inTurn, MAX_STEPS, type Plan } from '@/lib/follow-ups';
import { currentLang } from '@/lib/i18n';
import { tick } from '@/lib/haptic';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import type { TemplateField } from '@/web/shared';
import { Quiet, RoundButton, Word } from '../studio/parts';
import { toast } from '../Toast';
import { Button, Card, Field, Loading, Notice, Row, Sheet, Text, ToggleRow } from '../ui';

/** What a message fills in, of those a follow-up is likely to say. */
const FIELDS: TemplateField[] = ['first_name', 'company', 'my_name', 'my_company', 'card_link'];

/** The messages everyone in the workspace follows up with: what each says, and on which day. */
export function PlanEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const kept = useApi<Plan>(open ? `/follow-ups/plan?lang=${currentLang()}` : null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open && kept.data) setPlan(kept.data);
  }, [open, kept.data]);

  const steps = plan?.steps ?? [];
  const change = (at: number, body: string) => setPlan((p) => p && { ...p, steps: p.steps.map((s, i) => (i === at ? { ...s, body } : s)) });
  const move = (at: number, by: number) => (tick(), setPlan((p) => p && { ...p, steps: inTurn(p.steps, at, p.steps[at]!.days + by) }));
  const save = async () => {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      await api('/follow-ups/plan', { method: 'PUT', json: { steps: plan.steps.map((s) => ({ days: s.days, body: s.body.trim() })), autoEmail: plan.autoEmail } });
      toast(t('followUps.plan.saved'));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={open} title={t('followUps.plan.title')} onClose={onClose} closeLabel={t('common.close')}>
      <Text tone="muted">{t('followUps.plan.body')}</Text>
      {error || kept.error ? <Notice tone="danger">{error ?? kept.error}</Notice> : null}
      {!plan ? (
        <Loading />
      ) : (
        <>
          {steps.map((s, i) => (
            <Card key={i} style={{ gap: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text weight="semibold">{t('followUps.plan.message', { at: i + 1 })}</Text>
                <Row gap={6}>
                  <RoundButton size={36} icon="minus" label={t('followUps.plan.sooner')} onPress={() => move(i, -1)} testID={`plan-sooner-${i}`} />
                  <Text size="sm" weight="medium" style={{ minWidth: 92, textAlign: 'center' }} testID={`plan-days-${i}`}>
                    {t('followUps.plan.after', { count: s.days })}
                  </Text>
                  <RoundButton size={36} icon="plus" label={t('followUps.plan.later')} onPress={() => move(i, 1)} testID={`plan-later-${i}`} />
                </Row>
              </Row>
              <Field label={t('crm:compose.message')} value={s.body} onChangeText={(v) => change(i, v)} multiline maxLength={1000} style={{ minHeight: 136, textAlignVertical: 'top' }} testID={`plan-body-${i}`} />
              <Row gap={7} style={{ flexWrap: 'wrap' }}>
                {FIELDS.map((f) => (
                  <Word key={f} on={false} onPick={() => change(i, `${s.body}${s.body && !/\s$/.test(s.body) ? ' ' : ''}{{${f}}}`)}>
                    {t(`crm:compose.field.${f}`)}
                  </Word>
                ))}
              </Row>
              {steps.length > 1 ? <Quiet label={t('followUps.plan.remove')} tone="danger" onPress={() => setPlan({ ...plan, steps: steps.filter((_, j) => j !== i) })} testID={`plan-remove-${i}`} /> : null}
            </Card>
          ))}
          {steps.length < MAX_STEPS ? <Button small label={t('followUps.plan.add')} icon="plus" kind="secondary" onPress={() => setPlan({ ...plan, steps: inTurn([...steps, { days: Math.min(90, steps[steps.length - 1]!.days + 7), body: '' }], steps.length, steps[steps.length - 1]!.days + 7) })} testID="plan-add" /> : null}
          {plan.emailReady ? (
            <Card>
              <ToggleRow title={t('followUps.plan.auto')} hint={t('followUps.plan.autoHint')} value={plan.autoEmail} onChange={(autoEmail) => setPlan({ ...plan, autoEmail })} testID="plan-auto" />
            </Card>
          ) : null}
          <Button label={t('followUps.plan.save')} busy={busy} disabled={steps.some((s) => !s.body.trim())} onPress={() => void save()} testID="plan-save" />
          <View style={{ height: 1, backgroundColor: c.page }} />
        </>
      )}
    </Sheet>
  );
}
