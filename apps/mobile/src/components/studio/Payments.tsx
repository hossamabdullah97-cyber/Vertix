import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { WEB_BASE } from '@/lib/config';
import { useColors } from '@/lib/theme';
import { PAYMENT_BRANDS, paymentAddress, paymentBrand, paymentBrandLine } from '@/web/paymentBrands';
import { toast } from '../Toast';
import { Button, Field, Icon, Loading, Notice, Row, Text, Toggle } from '../ui';
import { Choice, Quiet } from './parts';
import type { PaymentLinkRow } from '@/lib/studio';

const HTTPS_LIKE = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const PLATFORMS = Object.values(PAYMENT_BRANDS).map((b) => ({ value: b.key, label: b.label }));
const isDefaultName = (v: string) => !v || PLATFORMS.some((p) => p.label === v);

/** A payment service's own icon, or its colour with a plain mark. */
export function PaymentLogo({ platform, size = 40 }: { platform: string; size?: number }) {
  const b = paymentBrand(platform);
  const png = b.logo?.endsWith('.png');
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.26, overflow: 'hidden', backgroundColor: png ? '#FFFFFF' : b.color, alignItems: 'center', justifyContent: 'center' }}>
      {png ? <Image source={{ uri: `${WEB_BASE}${b.logo}` }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors /> : <Icon name={b.icon} size={size * 0.5} color="#FFFFFF" />}
    </View>
  );
}

/**
 * Where the card's owner is paid: links that open in the payment app itself.
 * Nothing is paid through Vertex (apps/web/components/cards/PaymentLinksManager.tsx).
 */
export function Payments({ cardId, variantId, links, onChange }: { cardId: string; /** One of the card's other versions rather than the card itself. */ variantId?: string; links: PaymentLinkRow[] | null; onChange: (next: PaymentLinkRow[]) => void }) {
  const { t } = useTranslation('paymentLinks');
  const c = useColors();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const base = `/cards/${cardId}/payment-links`;
  const qs = variantId ? `?variantId=${encodeURIComponent(variantId)}` : '';
  if (!links) return <Loading />;

  const patch = async (id: string, body: Partial<PaymentLinkRow>) => {
    onChange(links.map((l) => (l.id === id ? { ...l, ...body } : l)));
    await api(`${base}/${id}${qs}`, { method: 'PATCH', json: body }).catch((e: Error) => (setError(e.message), onChange(links)));
  };
  const remove = async (link: PaymentLinkRow) => {
    onChange(links.filter((l) => l.id !== link.id));
    try {
      await api(`${base}/${link.id}${qs}`, { method: 'DELETE' });
      toast(t('removed'), async () => {
        await api(`${base}/${link.id}/restore`, { method: 'POST' });
        onChange(await api<PaymentLinkRow[]>(`${base}${qs}`));
      });
    } catch (e) {
      setError((e as Error).message);
      onChange(links);
    }
  };
  const move = (i: number, dir: -1 | 1) => {
    const next = [...links];
    next.splice(i + dir, 0, next.splice(i, 1)[0]!);
    onChange(next.map((l, order) => ({ ...l, order })));
    void api(`${base}/reorder${qs}`, { method: 'PATCH', json: { ids: next.map((l) => l.id) } }).catch((e: Error) => (setError(e.message), onChange(links)));
  };

  return (
    <View style={{ gap: 12 }} testID="payments">
      {links.length > 0 && (
        <Text size="sm" tone="muted">
          {t('activeCount', { active: links.filter((l) => l.isActive).length, total: links.length })}
        </Text>
      )}
      {links.map((l, i) => (
        <View key={l.id} style={{ borderRadius: 18, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }} testID="payment-link">
          <Row gap={12} style={{ paddingHorizontal: 12, minHeight: 64 }}>
            <PaymentLogo platform={l.platform} />
            <Pressable onPress={() => setOpen(open === l.id ? null : l.id)} accessibilityRole="button" accessibilityState={{ expanded: open === l.id }} style={{ flex: 1, minHeight: 64, justifyContent: 'center' }}>
              <Text weight="medium" tone={l.isActive ? 'ink' : 'muted'} numberOfLines={1}>
                {l.displayName}
              </Text>
              {paymentAddress(l.platform, l.url) || paymentBrandLine(l.platform, l.displayName) ? (
                <Text size="sm" tone="muted" numberOfLines={1}>
                  {paymentAddress(l.platform, l.url) || paymentBrandLine(l.platform, l.displayName)}
                </Text>
              ) : null}
            </Pressable>
            <Toggle value={l.isActive} onChange={(isActive) => void patch(l.id, { isActive })} label={t(l.isActive ? 'actions.active' : 'actions.inactive')} />
          </Row>
          {open === l.id && <EditLink link={l} onPatch={(body) => void patch(l.id, body)} onRemove={() => void remove(l)} up={i > 0 ? () => move(i, -1) : undefined} down={i < links.length - 1 ? () => move(i, 1) : undefined} />}
        </View>
      ))}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {adding ? (
        <NewLink
          onCancel={() => setAdding(false)}
          onAdd={async (body) => {
            const made = await api<PaymentLinkRow>(`${base}${qs}`, { method: 'POST', json: body });
            onChange([...links, made]);
            setAdding(false);
          }}
        />
      ) : (
        <>
          {!links.length && <Text tone="muted">{t('emptyState')}</Text>}
          <Button kind="secondary" icon="plus" label={t('addLink')} onPress={() => (setError(''), setAdding(true))} testID="payment-add" />
        </>
      )}
    </View>
  );
}

function EditLink({ link, onPatch, onRemove, up, down }: { link: PaymentLinkRow; onPatch: (body: Partial<PaymentLinkRow>) => void; onRemove: () => void; up?: () => void; down?: () => void }) {
  const { t } = useTranslation('paymentLinks');
  const { t: ed } = useTranslation('cardEditor');
  const [name, setName] = useState(link.displayName);
  const [url, setUrl] = useState(link.url);
  const [about, setAbout] = useState(link.description ?? '');
  const bad = !HTTPS_LIKE.test(url.trim());
  return (
    <View style={{ gap: 14, paddingHorizontal: 12, paddingBottom: 14, paddingTop: 4 }}>
      <Choice label={t('fields.method')} value={link.platform} options={PLATFORMS} onChange={(platform) => onPatch({ platform })} />
      <Field label={t('fields.displayName')} value={name} maxLength={60} onChangeText={setName} onBlur={() => (name.trim() ? name.trim() !== link.displayName && onPatch({ displayName: name.trim() }) : setName(link.displayName))} />
      <Field label={t('fields.url')} value={url} onChangeText={setUrl} keyboardType="url" autoCapitalize="none" autoCorrect={false} style={{ textAlign: 'left' }} error={bad ? t('errors.invalidUrl') : null} onBlur={() => !bad && url.trim() !== link.url && onPatch({ url: url.trim() })} />
      <Field label={t('fields.description')} value={about} maxLength={160} onChangeText={setAbout} placeholder={t('placeholders.description')} onBlur={() => about.trim() !== (link.description ?? '') && onPatch({ description: about.trim() || null })} />
      <Row gap={18} style={{ justifyContent: 'space-between' }}>
        <Quiet label={t('actions.delete')} tone="danger" onPress={onRemove} testID="payment-delete" />
        <Row gap={18}>
          {up && <Quiet label={ed('appsPart.earlier')} onPress={up} />}
          {down && <Quiet label={ed('appsPart.later')} onPress={down} />}
        </Row>
      </Row>
    </View>
  );
}

function NewLink({ onAdd, onCancel }: { onAdd: (body: object) => Promise<void>; onCancel: () => void }) {
  const { t } = useTranslation('paymentLinks');
  const [platform, setPlatform] = useState(PLATFORMS[0]!.value);
  const [displayName, setName] = useState(PLATFORMS[0]!.label);
  const [url, setUrl] = useState('');
  const [description, setAbout] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const problem = !displayName.trim() ? 'nameRequired' : !url.trim() ? 'urlRequired' : !HTTPS_LIKE.test(url.trim()) ? 'invalidUrl' : null;
    if (problem) return setError(t(`errors.${problem}`));
    setBusy(true);
    setError('');
    try {
      await onAdd({ platform, displayName: displayName.trim(), url: url.trim(), description: description.trim() || undefined });
    } catch (e) {
      setError((e as Error).message || t('errors.saveFailed'));
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 14 }}>
      <Choice
        label={t('fields.method')}
        value={platform}
        options={PLATFORMS}
        testID="payment-method"
        onChange={(key) => {
          setPlatform(key);
          // The name follows the service until it is given one of its own.
          if (isDefaultName(displayName)) setName(paymentBrand(key).label);
        }}
      />
      <Field label={t('fields.url')} value={url} onChangeText={setUrl} placeholder={t('placeholders.url')} keyboardType="url" autoCapitalize="none" autoCorrect={false} style={{ textAlign: 'left' }} testID="payment-url" />
      <Field label={t('fields.displayName')} value={displayName} maxLength={60} onChangeText={setName} placeholder={t('placeholders.displayName')} />
      <Field label={t('fields.description')} value={description} maxLength={160} onChangeText={setAbout} placeholder={t('placeholders.description')} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Row gap={8}>
        <Button label={busy ? t('saving') : t('addLink')} busy={busy} onPress={() => void add()} style={{ flex: 1 }} testID="payment-save" />
        <Button kind="secondary" label={t('cancel')} onPress={onCancel} disabled={busy} />
      </Row>
    </View>
  );
}
