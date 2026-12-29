import { useEffect, useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { whatsappHref, type Lead } from '@/lib/crm';
import { currentLang } from '@/lib/i18n';
import { write } from '@/lib/outbox';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { can } from '@/web/permissions';
import { renderTemplate, TEMPLATE_FIELDS } from '@/web/shared';
import { Button, Card, Divider, Field, ListItem, Loading, Notice, Row, Segmented, Sheet, Text } from '../ui';
import { Quiet, Word } from '../studio/parts';

export type Channel = 'WHATSAPP' | 'EMAIL';
interface Ready {
  id: string;
  name: string;
  channel: Channel;
  subject: string | null;
  body: string;
}
const BLANK = { name: '', channel: 'WHATSAPP' as Channel, subject: '', body: '' };

/**
 * Writes to a lead from the workspace's ready messages, filled with who they
 * are and who is writing, still theirs to change. Opening it in WhatsApp or
 * the mail app writes it down on the lead (apps/web/components/crm/ComposeMessage.tsx).
 */
export function Compose({ open, lead, first, onClose, onSent }: { open: boolean; lead: Lead; /** The message this lead's page suggests. */ first: string; onClose: () => void; onSent: () => void }) {
  const { t } = useTranslation('crm');
  const { me, workspace } = useSession();
  const list = useApi<Ready[]>(open ? `/message-templates?lang=${currentLang()}` : null);
  const cards = useApi<FullCard[]>(open ? '/cards' : null);
  const canWhatsApp = !!(lead.phone && whatsappHref(lead.phone));
  const [channel, setChannel] = useState<Channel>(canWhatsApp ? 'WHATSAPP' : 'EMAIL');
  const [picked, setPicked] = useState<string>('first');
  const [text, setText] = useState(first);
  const [subject, setSubject] = useState('');
  const [managing, setManaging] = useState(false);
  const ok = channel === 'WHATSAPP' ? canWhatsApp : !!lead.email;

  const values = useMemo(() => {
    const mine = (cards.data ?? []).filter((x) => x.ownerId === me?.id && x.isPublished);
    const card = mine.find((x) => x.slug === lead.card?.slug) ?? mine[0];
    const v = card?.vcardData ?? {};
    const str = (x: unknown) => (typeof x === 'string' ? x : '');
    const slug = lead.card?.slug ?? card?.slug;
    return {
      first_name: (lead.name ?? '').trim().split(/\s+/)[0] ?? '',
      name: lead.name ?? '',
      company: lead.company ?? '',
      my_name: me?.name || str(v.fullName),
      my_company: workspace?.org.name ?? str(v.company),
      my_phone: str(v.phone),
      card_link: slug ? cardUrl(slug) : '',
    };
  }, [cards.data, lead, me, workspace]);

  useEffect(() => {
    if (!open) return;
    setPicked('first');
    setText(first);
    setSubject('');
    setManaging(false);
    // The suggestion is taken as it was when the sheet opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (m: Ready | null) => {
    setPicked(m?.id ?? 'blank');
    setText(m ? renderTemplate(m.body, values) : '');
    setSubject(m?.subject ? renderTemplate(m.subject, values) : '');
  };

  async function send() {
    const href = channel === 'WHATSAPP' ? whatsappHref(lead.phone ?? '', text.trim()) : `mailto:${lead.email}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(text.trim())}`;
    if (!href) return;
    const templateId = picked === 'first' || picked === 'blank' ? undefined : picked;
    void write(`/leads/${lead.id}/contact`, { method: 'POST', json: { channel, note: text.trim(), ...(channel === 'EMAIL' && subject.trim() ? { subject: subject.trim() } : {}), ...(templateId ? { templateId } : {}) } }).then(onSent, () => undefined);
    onClose();
    await Linking.openURL(href).catch(() => undefined);
  }

  const mine = (list.data ?? []).filter((m) => m.channel === channel);
  return (
    <Sheet visible={open} title={managing ? t('compose.manageTitle') : t('compose.to', { name: lead.name || t('table.unknownLead') })} onClose={managing ? () => setManaging(false) : onClose} closeLabel={t('drawer.close')}>
      {managing ? (
        <ReadyMessages list={list.data ?? []} onChange={list.refresh} />
      ) : (
        <>
          <Segmented<Channel> value={channel} onChange={(c) => (setChannel(c), setPicked('blank'))} options={(['WHATSAPP', 'EMAIL'] as const).map((c) => ({ value: c, label: t(c === 'WHATSAPP' ? 'compose.whatsapp' : 'compose.email') }))} />
          {!ok ? <Notice tone="warning">{t(channel === 'WHATSAPP' ? 'compose.noPhone' : 'compose.noEmail')}</Notice> : null}
          <View style={{ gap: 9 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text weight="medium">{t('compose.ready')}</Text>
              {can(me, 'leads', 'basic') && <Quiet label={t('compose.manage')} onPress={() => setManaging(true)} testID="compose-manage" />}
            </Row>
            {list.loading && !list.data ? (
              <Loading />
            ) : (
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {channel === 'WHATSAPP' && (
                  <Word on={picked === 'first'} onPick={() => (setPicked('first'), setText(first))}>
                    {t('translation:lead.suggested')}
                  </Word>
                )}
                {mine.map((m) => (
                  <Word key={m.id} on={picked === m.id} onPick={() => pick(m)} testID="compose-ready">
                    {m.name}
                  </Word>
                ))}
                <Word on={picked === 'blank'} onPick={() => pick(null)}>
                  {t('compose.blank')}
                </Word>
              </Row>
            )}
          </View>
          {channel === 'EMAIL' && <Field label={t('compose.subject')} value={subject} onChangeText={setSubject} />}
          <Field label={t('compose.message')} value={text} onChangeText={setText} multiline style={{ minHeight: 170, textAlignVertical: 'top', paddingTop: 14 }} hint={t('compose.hint')} testID="compose-text" />
          <Button label={t(channel === 'WHATSAPP' ? 'compose.openWhatsapp' : 'compose.openEmail')} icon={channel === 'WHATSAPP' ? 'whatsapp' : 'mail'} kind={channel === 'WHATSAPP' ? 'whatsapp' : 'primary'} onPress={() => void send()} disabled={!ok || !text.trim()} testID="compose-send" />
        </>
      )}
    </Sheet>
  );
}

/** The workspace's ready messages, for those who keep them: add, change, remove. */
function ReadyMessages({ list, onChange }: { list: Ready[]; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('crm');
  const [draft, setDraft] = useState<(typeof BLANK & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
      await onChange();
    } catch (e) {
      setError((e as Error).message || t('compose.saveFailed'));
    } finally {
      setBusy(false);
    }
  };
  if (!draft)
    return (
      <>
        <Text tone="muted">{t('compose.manageHint')}</Text>
        <Card padded={false}>
          {list.map((m, i) => (
            <View key={m.id}>
              {i > 0 && <Divider />}
              <ListItem title={m.name} subtitle={m.body.replace(/\s+/g, ' ')} onPress={() => setDraft({ ...m, subject: m.subject ?? '' })} />
            </View>
          ))}
        </Card>
        <Button label={t('compose.add')} icon="plus" onPress={() => setDraft(BLANK)} testID="ready-add" />
      </>
    );
  const json = { name: draft.name.trim(), channel: draft.channel, subject: draft.channel === 'EMAIL' ? draft.subject.trim() || null : null, body: draft.body };
  return (
    <>
      <Field label={t('compose.name')} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} testID="ready-name" />
      <Segmented<Channel> value={draft.channel} onChange={(channel) => setDraft({ ...draft, channel })} options={(['WHATSAPP', 'EMAIL'] as const).map((c) => ({ value: c, label: t(c === 'WHATSAPP' ? 'compose.whatsapp' : 'compose.email') }))} />
      {draft.channel === 'EMAIL' && <Field label={t('compose.subject')} value={draft.subject} onChangeText={(subject) => setDraft({ ...draft, subject })} />}
      <Field label={t('compose.message')} value={draft.body} onChangeText={(body) => setDraft({ ...draft, body })} multiline style={{ minHeight: 150, textAlignVertical: 'top', paddingTop: 14 }} testID="ready-body" />
      <View style={{ gap: 9 }}>
        <Text size="sm" tone="muted">
          {t('compose.fields')}
        </Text>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {TEMPLATE_FIELDS.map((f) => (
            <Word key={f} on={false} onPick={() => setDraft({ ...draft, body: `${draft.body}${draft.body && !draft.body.endsWith(' ') ? ' ' : ''}{{${f}}}` })}>
              {t(`compose.field.${f}`)}
            </Word>
          ))}
        </Row>
      </View>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('compose.save')} busy={busy} disabled={!json.name || !json.body.trim()} onPress={() => void run(() => api(draft.id ? `/message-templates/${draft.id}` : '/message-templates', { method: draft.id ? 'PATCH' : 'POST', json }))} testID="ready-save" />
      <Row style={{ justifyContent: 'center' }} gap={20}>
        <Quiet label={t('compose.cancel')} tone="muted" onPress={() => setDraft(null)} />
        {draft.id && <Quiet label={t('compose.delete')} tone="danger" onPress={() => void sure(t('compose.delete'), t('compose.delete'), draft.name).then((yes) => void (yes && run(() => api(`/message-templates/${draft.id}`, { method: 'DELETE' }))))} />}
      </Row>
    </>
  );
}
