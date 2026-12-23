'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TEAM_LOCKS, teamLookFrom, teamLookOf, withTeamLook, type TeamLock, type TeamLook } from '@vertex/shared';
import { Icon } from '@/components/Icon';
import { authFetch, uploadImage, type Card } from '@/lib/client';
import { readyCoverOf } from '@/lib/covers';
import { logoColors, logoMark } from '@/lib/logo';
import { brandDesigns, dress, lookOf, type Look } from '@/lib/look';
import { buildProfile, type ProfileData } from '@/lib/profile';
import { LookChoice, LookThumb } from './LookThumb';
import { Grid, type LookPaneProps } from './LookPane';
import { Part, RING, Swipe, Switch } from './lookParts';

export interface EditorOrg {
  id: string;
  name: string;
  kind?: string;
  branding: Record<string, unknown> | null;
}

const MAX = 5 * 1024 * 1024;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A company's identity on its cards. It starts from the logo: its colours are
 * read, and eight designs made in them. A workspace's admins put the logo on
 * the workspace, and can keep parts of the look the same on every card; on a
 * card with no company behind it, the logo is the card's own.
 */
export function BrandPane({
  profile,
  look,
  coverImage,
  onLook,
  onDressed,
  locked,
  org,
  canManage,
  onOrg,
  cardId,
  theme,
  vcard,
}: Pick<LookPaneProps, 'profile' | 'look' | 'coverImage' | 'onLook' | 'onDressed' | 'locked'> & {
  org: EditorOrg | null;
  /** May change the workspace's logo and what its cards share. */
  canManage: boolean;
  /** Saves part of the workspace's branding. */
  onOrg: (branding: Record<string, unknown>) => Promise<void>;
  cardId: string;
  /** This card's look and details as they would be stored. */
  theme: Record<string, unknown>;
  vcard: Record<string, unknown>;
}) {
  const { t } = useTranslation('cardEditor');
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const company = !!org && org.kind !== 'PERSONAL';
  const logo = profile.brand?.logo ?? '';
  const mark = !!profile.brand?.mark;

  const [colors, setColors] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    setColors([]);
    if (logo) void logoColors(logo).then((c) => on && setColors(c));
    return () => {
      on = false;
    };
  }, [logo]);

  const take = async (f: File | undefined) => {
    if (!f) return;
    setProblem('');
    if (!f.type.startsWith('image/')) return setProblem(t('upload.notImage'));
    if (f.size > MAX) return setProblem(t('upload.tooLarge'));
    setBusy(true);
    const local = URL.createObjectURL(f);
    try {
      const [found, drawn] = await Promise.all([logoColors(local), logoMark(local)]);
      const [url, markUrl] = await Promise.all([uploadImage(f), drawn ? uploadImage(drawn) : Promise.resolve(null)]);
      if (company && canManage) {
        await onOrg({ logo: url, logoMark: markUrl, markOf: url });
        onLook({ logo: null, logoMark: null });
      } else onLook({ logo: url, logoMark: markUrl });
      // The card takes the logo's colours at once; the designs under it offer more.
      if (found.length && !locked.includes('colors')) onLook({ accent: found[0]!, accent2: found[1] ?? found[0]! }, 'colors');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : t('upload.failed'));
    } finally {
      URL.revokeObjectURL(local);
      setBusy(false);
    }
  };

  const photo = readyCoverOf(coverImage);
  const designs = useMemo(
    () =>
      brandDesigns(colors, photo, mark).map((d) => {
        // In the company's colours, whatever was picked before; their own photo and font stay.
        const to = dress({ ...look, own: look.own.filter((k) => k !== 'colors') }, coverImage, d, true);
        return { key: d.key, look: { ...to.look, own: look.own.includes('colors') ? look.own : [...look.own, 'colors' as const] }, coverImage: to.coverImage };
      }),
    [colors, photo, mark, look, coverImage],
  );
  const worn = (d: { look: Look; coverImage: string }) => same({ ...d.look, linksPicked: 0 }, { ...look, linksPicked: 0 }) && d.coverImage === coverImage;
  const maySet = !company || canManage;

  return (
    <div className="space-y-7">
      <Part title={t('look.logo.title')} hint={t(company ? (canManage ? 'look.logo.hintCompany' : 'look.logo.hintMember') : 'look.logo.hint')}>
        <button type="button" disabled={busy || !maySet} onClick={() => file.current?.click()} data-testid="brand-logo" className="flex w-full items-center gap-4 rounded-[20px] bg-elevated p-3.5 text-start transition-colors enabled:hover:bg-line">
          <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] bg-white text-[#14171c] ring-1 ring-inset ring-black/10">
            {logo && !busy ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="max-h-full max-w-full object-contain p-1.5" />
            ) : (
              <Icon name={busy ? 'loader' : 'plus'} size={22} className={busy ? 'animate-spin' : undefined} />
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-md font-semibold text-ink">{busy ? t('upload.uploading') : t(!maySet ? 'look.logo.company' : logo ? 'look.logo.change' : 'look.logo.add')}</span>
            {maySet && <span className="block text-sm text-muted">{t('look.logo.kinds')}</span>}
          </span>
        </button>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={t('look.logo.add')} data-testid="brand-logo-file" onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ''))} />
        {problem && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {problem}
          </p>
        )}
      </Part>

      {logo && colors.length > 0 && !locked.includes('colors') && (
        <>
          <Part title={t('look.logo.colors')} hint={t('look.logo.colorsHint')}>
            <Swipe label={t('look.logo.colors')}>
              {colors.map((c) => (
                <button key={c} type="button" onClick={() => onLook({ accent: c }, 'colors')} aria-label={c} aria-pressed={look.accent.toUpperCase() === c} data-testid="logo-color" className={`h-11 w-11 rounded-[13px] ring-1 ring-inset ring-black/15 ${look.accent.toUpperCase() === c ? RING : ''}`} style={{ background: c }} />
              ))}
            </Swipe>
          </Part>
          <Part title={t('look.logo.designs')}>
            <Grid>
              {designs.map((d) => (
                <LookChoice key={d.key} testId={`brand-${d.key}`} name={t(`look.brandDesigns.${d.key}`)} on={worn(d)} profile={profile} look={d.look} coverImage={d.coverImage} onPick={() => onDressed(d.look, d.coverImage)} />
              ))}
            </Grid>
          </Part>
        </>
      )}
      {logo && <Switch on={look.logoTag} onChange={() => onLook({ logoTag: !look.logoTag })} title={t('look.logo.tag')} hint={t('look.logo.tagHint')} testId="logo-tag" />}

      {company && canManage && <TeamPart org={org!} onOrg={onOrg} cardId={cardId} theme={theme} vcard={vcard} profile={profile} />}
    </div>
  );
}

/** What every card of the company shares, and how the others look with it. */
function TeamPart({ org, onOrg, cardId, theme, vcard, profile }: { org: EditorOrg; onOrg: (b: Record<string, unknown>) => Promise<void>; cardId: string; theme: Record<string, unknown>; vcard: Record<string, unknown>; profile: ProfileData }) {
  const { t } = useTranslation('cardEditor');
  const team = teamLookOf(org.branding);
  const [busy, setBusy] = useState(false);
  const [others, setOthers] = useState<Card[]>([]);
  useEffect(() => {
    authFetch<Card[]>('/cards')
      .then((list) => setOthers((Array.isArray(list) ? list : []).filter((c) => c.id !== cardId && c.orgId === org.id).slice(0, 3)))
      .catch(() => undefined);
  }, [cardId, org.id]);

  const save = async (locks: TeamLook['locks']) => {
    setBusy(true);
    try {
      // Turning one on takes this card's look as the team's, whole.
      await onOrg({ team: Object.values(locks).some(Boolean) ? teamLookFrom(theme, vcard, locks) : null });
    } catch {
      // The page's banner says why; the switch stays as it was.
    } finally {
      setBusy(false);
    }
  };
  return (
    <Part title={t('look.team.title')} hint={t('look.team.hint')}>
      <div className={busy ? 'pointer-events-none opacity-60' : undefined} data-testid="team-locks">
        {TEAM_LOCKS.map((k: TeamLock) => (
          <Switch key={k} on={!!team?.locks[k]} onChange={() => void save({ ...team?.locks, [k]: !team?.locks[k] })} title={t(`look.team.${k}`)} testId={`lock-${k}`} />
        ))}
      </div>
      {others.length > 0 && (
        <>
          <p className="mb-2.5 mt-5 text-sm text-muted">{t('look.team.others')}</p>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            {others.map((c) => (
              <TeamCard key={c.id} card={c} branding={org.branding} brand={profile.brand} />
            ))}
          </div>
        </>
      )}
    </Part>
  );
}

function TeamCard({ card, branding, brand }: { card: Card; branding: unknown; brand: ProfileData['brand'] }) {
  const shown = useMemo(() => {
    const c = withTeamLook({ theme: card.theme, vcardData: card.vcardData }, branding);
    return buildProfile({ slug: card.slug, theme: c.theme, vcardData: c.vcardData, sections: [], actions: card.actions ?? [], paymentLinks: [], brand });
  }, [card, branding, brand]);
  const look = useMemo(() => lookOf((withTeamLook({ theme: card.theme, vcardData: card.vcardData }, branding).theme ?? {}) as Record<string, unknown>), [card, branding]);
  return <LookThumb profile={shown} look={look} coverImage={shown.coverImage} width={122} height={196} />;
}
