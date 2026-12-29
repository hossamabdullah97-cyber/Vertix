'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { teamLookOf, withTeamLook } from '@vertex/shared';
import AppShell from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { ErrorBar, Segments } from '@/components/ui/Page';
import { Toggle } from '@/components/ui/Toggle';
import { BACKDROP_DEFAULT, BACKDROP_PARTS, BACKDROP_PERSON, backdropPath, backdropStyles, backdropVersion, readBackdropOptions, type BackdropOptions, type BackdropPart, type BackdropStyle } from '@/lib/backdrop';
import { authFetch, getActiveOrgId, getToken, type Card } from '@/lib/client';
import { brandOf, buildProfile } from '@/lib/profile';

interface Org {
  name: string;
  kind?: string;
  branding: Record<string, unknown> | null;
}

const APPS = ['zoom', 'meet', 'teams'] as const;
type CallApp = (typeof APPS)[number];
const KEPT = 'vertex_backdrop';

/** A card as what stands behind its owner in video calls: how they look in front of it, what it shows, and where to put it. */
export default function BackdropPage(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params);
  const router = useRouter();
  const { t } = useTranslation('cardEditor');
  const [card, setCard] = useState<Card | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<'ar' | 'en' | null>(null);
  const [options, setOptions] = useState<BackdropOptions>(BACKDROP_DEFAULT);
  const [linked, setLinked] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [app, setApp] = useState<CallApp>('zoom');

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent(`/cards/${id}/backdrop`)}`);
      return;
    }
    try {
      setOptions(readBackdropOptions(localStorage.getItem(KEPT)));
    } catch {
      // storage blocked: the usual choices
    }
    Promise.all([authFetch<Card>(`/cards/${id}`), getActiveOrgId() ? authFetch<Org>('/orgs/current').catch(() => null) : null]).then(
      ([c, o]) => {
        setOrg(o);
        setCard(c);
      },
      (e: Error) => setError(e.message),
    );
  }, [id, router]);

  const profile = useMemo(() => {
    if (!card) return null;
    const shown = withTeamLook({ theme: card.theme, vcardData: card.vcardData }, org && org.kind !== 'PERSONAL' ? org.branding : null);
    return buildProfile({ slug: card.slug, ...shown, sections: card.sections ?? [], actions: (card.actions ?? []).filter((a) => a.isActive), paymentLinks: [], brand: org ? brandOf(org) : null, viewLang: lang });
  }, [card, org, lang]);

  const live = card?.isPublished === true;
  const styles = profile ? backdropStyles(profile) : [];
  const chosen: BackdropOptions = styles.includes(options.style) ? options : { ...options, style: BACKDROP_DEFAULT.style };
  const as = profile ? { lang: profile.lang, v: backdropVersion(profile) } : {};
  const src = profile && live ? backdropPath(profile.slug, chosen, { ...as, width: 1280 }) : '';
  const has: Record<BackdropPart, boolean> = { logo: !!profile?.brand?.logo, job: !!(profile?.title || profile?.company || profile?.brand?.name), link: true };
  const locks = teamLookOf(org?.kind === 'PERSONAL' ? null : org?.branding)?.locks;

  function choose(next: BackdropOptions) {
    setOptions(next);
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch {
      // storage blocked: kept for this visit only
    }
  }

  async function publish() {
    setPublishing(true);
    setError('');
    try {
      const next = await authFetch<Card>(`/cards/${id}`, { method: 'PATCH', body: JSON.stringify({ isPublished: true }) });
      setCard((c) => (c ? { ...c, isPublished: next.isPublished, slug: next.slug } : c));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function sendLink() {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title: t('backdrop.title'), url });
      await navigator.clipboard.writeText(url);
      setLinked(true);
      setTimeout(() => setLinked(false), 2000);
    } catch {
      // closed, or not allowed
    }
  }

  return (
    <AppShell
      title={
        <>
          <Link href={`/cards/${id}`} aria-label={t('signature.back')} title={t('signature.back')} className="-ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-muted hover:bg-ink/5 hover:text-ink">
            <Icon name="arrow-left" size={20} className="rtl:rotate-180" />
          </Link>
          <span className="truncate">{t('backdrop.title')}</span>
        </>
      }
    >
      <p className="max-w-[640px] text-md leading-relaxed text-muted max-md:-mt-2">{t('backdrop.intro')}</p>
      {error && <ErrorBar onDismiss={() => setError('')}>{error}</ErrorBar>}

      <div className="mt-4 grid items-start gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
        <section className="v-panel min-w-0">
          <h2 className="text-lg font-semibold text-ink">{t('backdrop.preview')}</h2>
          <InCall key={live ? 'live' : 'draft'} src={src} alt={t('backdrop.alt', { name: profile?.name ?? '' })} color={profile?.accent} waiting={!card && !error} />
          {card && !live ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-md font-semibold text-ink">{t('signature.draftTitle')}</p>
                <p className="text-md text-muted">{t('backdrop.draftBody')}</p>
              </div>
              <button type="button" onClick={() => void publish()} disabled={publishing} className="v-btn !h-[52px] px-6 text-md max-sm:w-full">
                {publishing ? t('signature.publishing') : t('signature.publish')}
              </button>
            </div>
          ) : (
            profile && (
              <a href={backdropPath(profile.slug, chosen, { ...as, save: true })} download className="v-btn mt-4 !h-[52px] w-full text-md">
                <Icon name="download" size={18} /> {t('backdrop.download')}
              </a>
            )
          )}
          <p className="mt-3 text-sm leading-relaxed text-muted">{t('backdrop.mirrored')}</p>
        </section>

        <section className="v-panel lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h2 className="text-lg font-semibold text-ink">{t('backdrop.style')}</h2>
          <div role="radiogroup" aria-label={t('backdrop.style')} className="mt-3 grid grid-cols-2 gap-2">
            {profile &&
              styles.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={chosen.style === s}
                  onClick={() => choose({ ...options, style: s })}
                  className={`flex flex-col gap-2 rounded-[16px] bg-elevated p-2 pb-2.5 text-center text-sm max-md:bg-surface ${chosen.style === s ? 'font-semibold text-ink ring-2 ring-inset ring-accent' : 'text-muted hover:text-ink'}`}
                >
                  <Swatch style={s} color={profile.accent} photo={profile.coverImage} rtl={(profile.lang === 'ar') !== options.swap} />
                  {t(`backdrop.styles.${s}`)}
                </button>
              ))}
          </div>

          {profile && profile.langs.length > 1 && (
            <>
              <h2 className="mt-6 text-lg font-semibold text-ink">{t('signature.language')}</h2>
              <div className="mt-3 max-md:[&>div]:bg-line">
                <Segments label={t('signature.language')} full options={profile.langs.map((l) => ({ id: l, label: t(`signature.languages.${l}`) }))} value={profile.lang} onChange={setLang} />
              </div>
            </>
          )}

          <h2 className="mt-6 text-lg font-semibold text-ink">{t('backdrop.show')}</h2>
          <ul className="mt-1 divide-y divide-line">
            {BACKDROP_PARTS.filter((p) => has[p]).map((p) => (
              <li key={p} className="flex min-h-[52px] items-center justify-between gap-3 text-md text-ink">
                {t(`backdrop.parts.${p}`)}
                <Toggle on={!options.hide.includes(p)} label={t(`backdrop.parts.${p}`)} onChange={() => choose({ ...options, hide: options.hide.includes(p) ? options.hide.filter((x) => x !== p) : [...options.hide, p] })} />
              </li>
            ))}
            <li className="flex min-h-[52px] items-center justify-between gap-3 py-2 text-md text-ink">
              <span className="min-w-0">
                {t('backdrop.swap')}
                <span className="block text-sm text-muted">{t('backdrop.swapHint')}</span>
              </span>
              <Toggle on={options.swap} label={t('backdrop.swap')} onChange={() => choose({ ...options, swap: !options.swap })} />
            </li>
          </ul>
          {(locks?.logo || locks?.colors) && <p className="mt-2 text-sm leading-relaxed text-muted">{t('signature.team')}</p>}
        </section>

        <section className="v-panel min-w-0" data-testid="backdrop-how">
          <h2 className="text-lg font-semibold text-ink">{t('backdrop.how')}</h2>
          <div className="mt-3 rounded-[16px] bg-surface p-4 md:hidden">
            <p className="text-md font-semibold text-ink">{t('backdrop.phoneTitle')}</p>
            <p className="mt-1 text-md leading-relaxed text-muted">{t('backdrop.phoneBody')}</p>
            <button type="button" onClick={() => void sendLink()} className="v-btn v-btn-ghost mt-3 !h-12 w-full text-md">
              <Icon name={linked ? 'check' : 'send'} size={16} /> {linked ? t('signature.linkCopied') : t('signature.send')}
            </button>
          </div>
          <div className="mt-3 max-md:[&>div]:bg-line">
            <Segments label={t('backdrop.how')} full options={APPS.map((a) => ({ id: a, label: t(`backdrop.apps.${a}`) }))} value={app} onChange={setApp} />
          </div>
          <ol className="mt-4 space-y-3">
            {(['1', '2', '3', '4'] as const).map((n) => (
              <li key={`${app}${n}`} className="flex gap-3 text-md leading-relaxed text-ink">
                <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-accent text-sm font-semibold text-white">{Number(n)}</span>
                <span className="min-w-0">{t(`backdrop.steps.${app}.${n}`)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm leading-relaxed text-muted">{t('backdrop.changes')}</p>
        </section>
      </div>
    </AppShell>
  );
}

/** The picture with someone in front of it. The one before stays until the next has arrived. */
function InCall({ src, alt, color, waiting }: { src: string; alt: string; color?: string; waiting: boolean }) {
  const { t } = useTranslation('cardEditor');
  const [shown, setShown] = useState('');
  const [failed, setFailed] = useState('');
  const [again, setAgain] = useState(0);
  const missing = !!src && failed === src;
  const pictures = [...new Set([shown, missing ? '' : src])].filter(Boolean);
  return (
    <div className="relative mt-3 aspect-video overflow-hidden rounded-[18px] border border-line bg-elevated" data-testid="backdrop-preview" aria-busy={waiting || (!!src && !missing && shown !== src)}>
      {waiting || (src && !shown && !missing) ? <div className="v-skeleton absolute inset-0" /> : <div className="absolute inset-0" style={{ background: color }} />}
      {pictures.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={`${p}${again}`} src={p} alt={p === src ? alt : ''} onLoad={() => setShown(p)} onError={() => setFailed(p)} className={`absolute inset-0 h-full w-full object-cover ${p === shown ? '' : 'opacity-0'}`} />
      ))}
      <svg aria-hidden viewBox="0 0 1920 1080" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="person" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c3cad6" />
            <stop offset="1" stopColor="#8f99aa" />
          </linearGradient>
        </defs>
        <path d={BACKDROP_PERSON} fill="url(#person)" />
      </svg>
      {missing && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-elevated text-md text-ink">
          {t('backdrop.failed')}
          <button
            type="button"
            onClick={() => {
              setFailed('');
              setAgain((n) => n + 1);
            }}
            className="v-btn v-btn-ghost !h-11 text-md"
          >
            {t('backdrop.retry')}
          </button>
        </div>
      )}
    </div>
  );
}

const WALLS: Record<Exclude<BackdropStyle, 'color' | 'photo'>, string> = { light: 'linear-gradient(200deg, #f6f8fb, #dfe4ec)', dark: 'linear-gradient(200deg, #262d3d, #0b0e15)' };
/** Each look in small: the name's lines on one side, the code on the other. */
function Swatch({ style, color, photo, rtl }: { style: BackdropStyle; color: string; photo: string; rtl: boolean }) {
  const ink = style === 'light' ? 'bg-[#10141c]' : 'bg-white';
  return (
    <span aria-hidden dir={rtl ? 'rtl' : 'ltr'} className="relative flex aspect-video w-full items-start justify-between overflow-hidden rounded-[10px] border border-line p-2" style={{ background: style === 'color' ? color : style === 'photo' ? `center/cover url(${JSON.stringify(photo)})` : WALLS[style] }}>
      {style === 'photo' && <span className="absolute inset-0 bg-[#080c16]/45" />}
      <span className="relative flex flex-col gap-1">
        <span className={`h-1.5 w-9 rounded-full ${ink}`} />
        <span className={`h-1 w-6 rounded-full opacity-60 ${ink}`} />
      </span>
      <span className="relative h-5 w-5 rounded-[5px] border border-line bg-white p-[3px]">
        <span className="block h-full w-full rounded-[2px]" style={{ background: color }} />
      </span>
    </span>
  );
}
