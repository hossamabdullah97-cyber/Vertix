import { useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, useWindowDimensions, View } from 'react-native';
import { Stack } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/Toast';
import { Button, Card, Empty, Ghost, Icon, Notice, Row, Screen, Sheet, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { pickLogo, uploadImage } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { can } from '@/web/permissions';

interface Asset {
  id: string;
  name: string;
  url: string;
  mimeType: string | null;
  createdAt: string;
}

/** Pictures anyone in the workspace can use again: logos, backgrounds, products. */
export default function Files() {
  const { t } = useTranslation('organizations');
  const c = useColors();
  const { me } = useSession();
  const { width } = useWindowDimensions();
  const files = useApi<Asset[]>('/orgs/assets');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Asset | null>(null);
  const manage = can(me, 'workspace');
  const side = Math.floor((Math.min(width, 640) - 36 - 12) / 2);

  async function add() {
    setError(null);
    try {
      // As it is, uncropped: a logo keeps what is see-through in it.
      const f = await pickLogo();
      if (!f) return;
      setBusy(true);
      const url = await uploadImage(f);
      const made = await api<Asset>('/orgs/assets', { method: 'POST', json: { name: f.name, url, mimeType: f.type, size: Math.round((f.data.length * 3) / 4) } });
      files.setData((l) => [made, ...(l ?? [])]);
      toast(t('toasts.uploaded'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(a: Asset) {
    if (!(await sure(t('files.deleteTitle'), t('files.delete'), t('files.deleteBody')))) return;
    try {
      await api(`/orgs/assets/${a.id}`, { method: 'DELETE' });
      files.setData((l) => l?.filter((x) => x.id !== a.id) ?? null);
      setOpen(null);
      toast(t('toasts.deleted'));
    } catch (e) {
      setOpen(null);
      setError((e as Error).message);
    }
  }

  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={files.refreshing} onRefresh={files.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('sections.files') }} />
      <Text tone="muted">{t('files.intro')}</Text>
      {error || (files.error && !files.data) ? <Notice tone="danger">{error ?? files.error}</Notice> : null}
      {manage ? <Button label={t(busy ? 'files.uploading' : 'files.upload')} icon="upload" busy={busy} onPress={() => void add()} testID="files-add" /> : null}
      {!files.data && !files.error ? <Ghost height={150} /> : null}
      {files.data && !files.data.length ? <Empty icon="image" title={t('files.emptyTitle')} body={t('files.emptyBody')} /> : null}
      <Row gap={12} align="flex-start" style={{ flexWrap: 'wrap' }}>
        {(files.data ?? []).map((a) => (
          <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.name} onPress={() => setOpen(a)} testID="file" style={({ pressed }) => ({ width: side, opacity: pressed ? 0.85 : 1, gap: 6 })}>
            <Picture file={a} height={side * 0.75} />
            <Text size="sm" weight="medium" numberOfLines={1}>
              {a.name}
            </Text>
          </Pressable>
        ))}
      </Row>
      <Sheet visible={!!open} title={open?.name ?? ''} onClose={() => setOpen(null)} closeLabel={t('dismiss')}>
        {open ? (
          <>
            <Picture file={open} height={260} />
            <Text size="sm" tone="muted">
              {date(open.createdAt)}
            </Text>
            <Card padded={false}>
              <View style={{ gap: 10, padding: 14 }}>
                <Button label={t('files.copyLink')} icon="copy" kind="secondary" onPress={() => void Clipboard.setStringAsync(open.url).then(() => (setOpen(null), toast(t('toasts.linkCopied'))))} testID="file-copy" />
                <Button label={t('files.open')} icon="external-link" kind="secondary" onPress={() => void Linking.openURL(open.url)} />
                {manage ? <Button label={t('files.delete')} icon="trash" kind="danger" onPress={() => void remove(open)} testID="file-delete" /> : null}
              </View>
            </Card>
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

function Picture({ file, height }: { file: Asset; height: number }) {
  const c = useColors();
  return (
    <View style={{ height, borderRadius: radius.md, backgroundColor: c.elevated, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {(file.mimeType ?? 'image/').startsWith('image/') ? <Image source={{ uri: file.url }} resizeMode="contain" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors /> : <Icon name="file-text" size={30} color={c.muted} />}
    </View>
  );
}
