import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { isZapierHook, ZAP_EVENTS } from '@/web/integrations';
import { Choice } from '../studio/parts';
import { Button, Card, Field, Ghost, Notice, Row, Text } from '../ui';
import { CODE, eventLabel, eventOptions, LTR, Section, Steps, type Said } from './shared';

interface Hook {
  id: string;
  url: string;
  events: string[];
}

/** Zaps that start from what happens here, each at an address of Zapier's own, and how a Zap acts here: with a key. */
export function Zapier({ onChange, onKeys }: { onChange: () => Promise<unknown>; onKeys: () => void }) {
  const { t } = useTranslation('integrations');
  const hooks = useApi<Hook[]>('/zapier/hooks');
  const [url, setUrl] = useState('');
  const [event, setEvent] = useState<string>(ZAP_EVENTS[0]);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Said>(null);
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setSaid(null);
    try {
      await work();
    } catch (e) {
      setSaid({ tone: 'danger', text: (e as Error).message });
    } finally {
      setBusy('');
    }
  };
  const example = async (id: string) => {
    const r = await api<{ ok: boolean; status: number }>(`/zapier/hooks/${id}/test`, { method: 'POST' });
    setSaid(r.ok ? { tone: 'success', text: t('apps.zapier.testSent') } : { tone: 'danger', text: t('apps.zapier.testFailed', { status: r.status || '—' }) });
  };
  const add = () =>
    run('add', async () => {
      const made = await api<{ id: string }>('/zapier/hooks', { method: 'POST', json: { hookUrl: url.trim(), event } });
      setUrl('');
      await Promise.all([hooks.refresh(), onChange()]);
      // An example right away, so Zapier has fields to join.
      await example(made.id);
    });
  const wrong = !!url.trim() && !isZapierHook(url);
  return (
    <>
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      <Section title={t('apps.zapier.listening')}>
        {!hooks.data && !hooks.error ? <Ghost height={64} /> : null}
        {hooks.data && !hooks.data.length ? <Text tone="muted">{t('apps.zapier.none')}</Text> : null}
        {(hooks.data ?? []).map((h) => (
          <Card key={h.id} style={{ gap: 12 }}>
            <View testID="zapier-hook">
              <Text weight="semibold">{h.events.map((e) => eventLabel(t, e)).join(t('translation:tools.comma'))}</Text>
              <Text size="sm" tone="muted" numberOfLines={1} style={LTR}>
                hooks.zapier.com {h.url}
              </Text>
            </View>
            <Row gap={10}>
              <Button small kind="secondary" label={t('apps.zapier.test')} busy={busy === `test:${h.id}`} disabled={!!busy} onPress={() => void run(`test:${h.id}`, () => example(h.id))} style={{ flex: 1 }} />
              <Button
                small
                kind="danger"
                label={t('apps.zapier.remove')}
                disabled={!!busy}
                onPress={() =>
                  void run('remove', async () => {
                    await api(`/zapier/hooks/${h.id}`, { method: 'DELETE' });
                    await Promise.all([hooks.refresh(), onChange()]);
                  })
                }
                style={{ flex: 1 }}
                testID="zapier-remove"
              />
            </Row>
          </Card>
        ))}
      </Section>
      <Section title={t('apps.zapier.addTitle')} hint={t('apps.zapier.addHint')}>
        <Steps steps={[1, 2, 3].map((n) => t(`apps.zapier.step${n}`))} />
        <Choice label={t('apps.zapier.when')} value={event} onChange={setEvent} options={eventOptions(t, ZAP_EVENTS)} />
        <Field label={t('apps.zapier.hookUrl')} value={url} onChangeText={setUrl} keyboardType="url" placeholder="https://hooks.zapier.com/hooks/catch/…" error={wrong ? t('apps.zapier.notZapier') : null} {...CODE} style={LTR} testID="zapier-url" />
        <Button label={t('apps.zapier.connect')} icon="send" busy={busy === 'add'} disabled={!url.trim() || wrong || !!busy} onPress={() => void add()} testID="zapier-add" />
      </Section>
      <Section title={t('apps.zapier.actTitle')} hint={t('apps.zapier.actHint')}>
        <Button kind="secondary" icon="lock" label={t('apps.zapier.makeKey')} onPress={onKeys} />
      </Section>
    </>
  );
}
