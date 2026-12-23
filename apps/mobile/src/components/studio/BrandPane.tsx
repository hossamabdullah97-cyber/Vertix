import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import { fileFromData, pickLogo, uploadImage } from '@/lib/upload';
import { useStudio } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { readyCoverOf } from '@/web/covers';
import { brandDesigns, dress, lookOf } from '@/web/look';
import { buildProfile } from '@/web/profile';
import { TEAM_LOCKS, teamLookFrom, withTeamLook, type TeamLook } from '@/web/shared';
import type { LogoRead } from '../LogoReader';
import { Icon, Notice, Row, Text } from '../ui';
import { Looks, wornOf, type LookChoice } from './Looks';
import { Part, Swatch, Swipe, SwitchRow } from './parts';

/**
 * A company's identity on its cards. It starts from the logo: its colours are
 * read, and eight designs made in them. A workspace's admins put the logo on
 * the workspace, and can keep parts of the look the same on every card; on a
 * card with no company behind it, the logo is the card's own
 * (apps/web/components/studio/BrandPane.tsx).
 */
export function BrandPane({ read }: { read: (src: string, mark?: boolean) => Promise<LogoRead> }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { profile, look, coverImage, onLook, onDressed, locked, company, manages, saveOrg, team, theme, vcard } = useStudio();
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const logo = profile.brand?.logo ?? '';
  const mark = !!profile.brand?.mark;
  const [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    setColors([]);
    if (logo) void read(logo).then((r) => on && setColors(r.colors));
    return () => {
      on = false;
    };
  }, [logo, read]);

  const take = async () => {
    setProblem('');
    try {
      const f = await pickLogo();
      if (!f) return;
      setBusy(true);
      const found = await read(f.data, true);
      const [url, markUrl] = await Promise.all([uploadImage(f), found.mark ? uploadImage(fileFromData(found.mark, 'mark.png')).catch(() => null) : null]);
      if (company && manages) {
        await saveOrg({ logo: url, logoMark: markUrl, markOf: url });
        onLook({ logo: null, logoMark: null });
      } else onLook({ logo: url, logoMark: markUrl });
      // The card takes the logo's colours at once; the designs under it offer more.
      const [first, second] = found.colors;
      if (first && !locked.includes('colors')) onLook({ accent: first, accent2: second ?? first }, 'colors');
    } catch (e) {
      setProblem((e as Error).message || t('upload.failed'));
    } finally {
      setBusy(false);
    }
  };

  const photo = readyCoverOf(coverImage);
  const choices = useMemo(
    () =>
      brandDesigns(colors, photo, mark).map((d) => {
        // In the company's colours, whatever was picked before; their own photo and font stay.
        const to = dress({ ...look, own: look.own.filter((k) => k !== 'colors') }, coverImage, d, true);
        return { key: d.key, name: t(`look.brandDesigns.${d.key}`), look: { ...to.look, own: look.own.includes('colors') ? look.own : [...look.own, 'colors' as const] }, coverImage: to.coverImage };
      }),
    [colors, photo, mark, look, coverImage, t],
  );
  const maySet = !company || manages;

  /** Turning one on takes this card's look as the team's, whole. */
  const share = async (locks: TeamLook['locks']) => {
    setSaving(true);
    await saveOrg({ team: Object.values(locks).some(Boolean) ? teamLookFrom(theme, vcard, locks) : null }).catch(() => undefined);
    setSaving(false);
  };

  return (
    <View style={{ gap: 28 }}>
      <Part title={t('look.logo.title')} hint={t(company ? (manages ? 'look.logo.hintCompany' : 'look.logo.hintMember') : 'look.logo.hint')}>
        <Pressable disabled={busy || !maySet} onPress={() => void take()} accessibilityRole="button" testID="brand-logo" style={({ pressed }) => ({ borderRadius: 20, backgroundColor: pressed ? c.elevated : c.surface, padding: 14 })}>
          <Row gap={16}>
            <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(0, 0, 0, 0.1)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              {busy ? <ActivityIndicator color="#14171C" /> : logo ? <Image source={{ uri: logo }} style={{ width: 58, height: 58 }} resizeMode="contain" /> : <Icon name="plus" size={23} color="#14171C" />}
            </View>
            <View style={{ flex: 1 }}>
              <Text weight="semibold">{busy ? t('upload.uploading') : t(!maySet ? 'look.logo.company' : logo ? 'look.logo.change' : 'look.logo.add')}</Text>
              {maySet && (
                <Text size="sm" tone="muted">
                  {t('look.logo.kinds')}
                </Text>
              )}
            </View>
          </Row>
        </Pressable>
        {problem ? (
          <View style={{ marginTop: 8 }}>
            <Notice tone="danger">{problem}</Notice>
          </View>
        ) : null}
      </Part>

      {logo && colors.length > 0 && !locked.includes('colors') ? (
        <>
          <Part title={t('look.logo.colors')} hint={t('look.logo.colorsHint')}>
            <Swipe label={t('look.logo.colors')}>
              {colors.map((x) => (
                <Swatch key={x} color={x} on={look.accent.toUpperCase() === x} onPick={() => onLook({ accent: x }, 'colors')} testID="logo-color" />
              ))}
            </Swipe>
          </Part>
          <Part title={t('look.logo.designs')}>
            <Looks choices={choices} on={wornOf(choices, look, coverImage)} onPick={onDressed} />
          </Part>
        </>
      ) : null}
      {logo ? <SwitchRow on={look.logoTag} onChange={() => onLook({ logoTag: !look.logoTag })} title={t('look.logo.tag')} hint={t('look.logo.tagHint')} testID="logo-tag" /> : null}

      {company && manages && (
        <Part title={t('look.team.title')} hint={t('look.team.hint')}>
          <View style={{ opacity: saving ? 0.6 : 1 }} pointerEvents={saving ? 'none' : 'auto'}>
            {TEAM_LOCKS.map((k) => (
              <SwitchRow key={k} on={!!team?.locks[k]} onChange={() => void share({ ...team?.locks, [k]: !team?.locks[k] })} title={t(`look.team.${k}`)} testID={`lock-${k}`} />
            ))}
          </View>
          <Teammates />
        </Part>
      )}
    </View>
  );
}

/** How the company's other cards look with what it shares. */
function Teammates() {
  const { t } = useTranslation('cardEditor');
  const { id, org, profile } = useStudio();
  const [others, setOthers] = useState<FullCard[]>([]);
  useEffect(() => {
    api<(FullCard & { orgId?: string })[]>('/cards').then((l) => setOthers(l.filter((x) => x.id !== id && x.orgId === org?.id).slice(0, 3)), () => undefined);
  }, [id, org?.id]);
  const choices = useMemo<LookChoice[]>(
    () =>
      others.map((x) => {
        const shown = withTeamLook<Record<string, unknown> | null, Record<string, unknown> | null>({ theme: x.theme, vcardData: x.vcardData }, org?.branding);
        const p = buildProfile({ slug: x.slug, ...shown, sections: [], actions: x.actions ?? [], paymentLinks: [], brand: profile.brand });
        return { key: x.id, name: p.name, look: lookOf(shown.theme, shown.vcardData), coverImage: p.coverImage, profile: p };
      }),
    [others, org?.branding, profile.brand],
  );
  if (!choices.length) return null;
  return (
    <View style={{ marginTop: 18, gap: 8 }}>
      <Text size="sm" tone="muted">
        {t('look.team.others')}
      </Text>
      <Looks choices={choices} on={null} />
    </View>
  );
}
