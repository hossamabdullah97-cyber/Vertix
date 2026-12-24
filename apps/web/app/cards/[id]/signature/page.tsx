'use client';

import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { teamLookOf, withTeamLook } from '@vertex/shared';
import AppShell from '@/components/AppShell';
import { Icon } from '@/components/Icon';
import { SignaturePreview } from '@/components/signature/Preview';
import { ErrorBar, Segments } from '@/components/ui/Page';
import { Toggle } from '@/components/ui/Toggle';
import { previewVersion } from '@/lib/card-preview';
import { authFetch, getActiveOrgId, getToken, type Card } from '@/lib/client';
import { copyRich } from '@/lib/copy-rich';
import { brandOf, buildProfile } from '@/lib/profile';
import {
  readSignatureOptions,
  SIGNATURE_DEFAULT,
  SIGNATURE_LAYOUTS,
  SIGNATURE_PARTS,
  signatureData,
  signatureHas,
  signatureHtml,
  signatureText,
  type SignatureLayout,
  type SignatureOptions,
  type SignaturePart,
  type SignaturePicture,
} from '@/lib/signature';

interface Org {
  name: string;
  kind?: string;
  branding: Record<string, unknown> | null;
}

const APPS = ['gmail', 'outlook', 'iphone'] as const;
type MailApp = (typeof APPS)[number];
const LINKS: Partial<Record<MailApp, { href: string; label: 'openGmail' | 'openOutlook' }>> = {
  gmail: { href: 'https://mail.google.com/mail/#settings/general', label: 'openGmail' },
  outlook: { href: 'https://outlook.live.com/mail/', label: 'openOutlook' },
};
const KEPT = 'vertex_signature';

/** The first of these addresses that opens as a picture, with its size. */
async function firstPicture(...addresses: string[]): Promise<SignaturePicture | null> {
  for (const src of addresses.filter(Boolean)) {
    const got = await new Promise<SignaturePicture | null>((done) => {
      const el = new Image();
      el.onload = () => done({ src, width: el.naturalWidth || 1, height: el.naturalHeight || 1 });
      el.onerror = () => done(null);
      el.src = src;
    });
    if (got) return got;
  }
  return null;
}

/** A card as a signature for its owner's email: how it looks, what it shows, and where to paste it. */
export default function SignaturePage(props: { params: Promise<{ id: string }> }) {
  const { id } = use(props.params);
  const router = useRouter();
  const { t } = useTranslation('cardEditor');
  const [card, setCard] = useState<Card | null>(null);
  const [org, setOrg] = useState<Org | null>(null);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<'ar' | 'en' | null>(null);
  const [options, setOptions] = useState<SignatureOptions>(SIGNATURE_DEFAULT);
  /** The pictures, for the card and language they were made for. */
  const [pictures, setPictures] = useState<{ of: string; photo: string; logo: SignaturePicture | null } | null>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const [linked, setLinked] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [app, setApp] = useState<MailApp>('gmail');

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent(`/cards/${id}/signature`)}`);
      return;
    }
    try {
      setOptions(readSignatureOptions(localStorage.getItem(KEPT)));
    } catch {
      // storage blocked: the usual choices
    }
    // Together: a signature shown before the company's look arrives would be another one.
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
    return buildProfile({
      slug: card.slug,
      ...shown,
      sections: card.sections ?? [],
      actions: (card.actions ?? []).filter((a) => a.isActive),
      paymentLinks: [],
      brand: org ? brandOf(org) : null,
      viewLang: lang,
    });
  }, [card, org, lang]);

  const live = card?.isPublished === true;
  const version = profile ? `${previewVersion(profile)}-${profile.lang}-${live}` : '';
  useEffect(() => {
    if (!profile || !version) return;
    let on = true;
    const face = `${window.location.origin}/c/${encodeURIComponent(profile.slug)}/face?v=${version}`;
    // From the card's own address; where it can't give them (a draft, a passcode, a WebP), the files themselves.
    void Promise.all([
      firstPicture(live ? `${face}&lang=${profile.lang}` : '', profile.avatar),
      firstPicture(live && profile.brand?.logo ? `${face}&of=logo` : '', profile.brand?.logo ?? ''),
    ]).then(([photo, logo]) => on && setPictures({ of: version, photo: photo?.src ?? '', logo }));
    return () => {
      on = false;
    };
  }, [profile, version, live]);

  const data = useMemo(
    () => (profile && pictures ? signatureData(profile, card?.vcardData ?? {}, window.location.origin, pictures) : null),
    [profile, pictures, card],
  );
  const html = data ? signatureHtml(data, options) : '';
  const has = data ? signatureHas(data) : null;
  const locks = teamLookOf(org?.kind === 'PERSONAL' ? null : org?.branding)?.locks;

  function choose(next: SignatureOptions) {
    setOptions(next);
    setCopied(null);
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch {
      // storage blocked: kept for this visit only
    }
  }

  async function copy() {
    if (!data) return;
    setCopied((await copyRich(html, signatureText(data, options))) ? 'yes' : 'no');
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
      if (navigator.share) return await navigator.share({ title: t('signature.title'), url });
      await navigator.clipboard.writeText(url);
      setLinked(true);
      setTimeout(() => setLinked(false), 2000);
    } catch {
      // closed, or not allowed
    }
  }

  const go = LINKS[app];
  return (
    <AppShell
      title={
        <>
          <Link href={`/cards/${id}`} aria-label={t('signature.back')} title={t('signature.back')} className="-ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-muted hover:bg-ink/5 hover:text-ink">
            <Icon name="arrow-left" size={20} className="rtl:rotate-180" />
          </Link>
          <span className="truncate">{t('signature.title')}</span>
        </>
      }
    >
      <p className="max-w-[640px] text-md leading-relaxed text-muted max-md:-mt-2">{t('signature.intro')}</p>
      {error && <ErrorBar onDismiss={() => setError('')}>{error}</ErrorBar>}

      <div className="mt-4 grid items-start gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
          <section className="v-panel min-w-0">
            <h2 className="text-lg font-semibold text-ink">{t('signature.preview')}</h2>
            <div className="mt-3 overflow-hidden rounded-[18px] border border-line bg-white">
              {data && profile ? (
                <SignaturePreview html={html} lang={profile.lang} title={t('signature.preview')} />
              ) : error ? null : (
                <div className="h-[300px] p-6">
                  <div className="v-skeleton h-full rounded-[14px]" />
                </div>
              )}
            </div>
            {card && !live ? (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-md font-semibold text-ink">{t('signature.draftTitle')}</p>
                  <p className="text-md text-muted">{t('signature.draftBody')}</p>
                </div>
                <button type="button" onClick={() => void publish()} disabled={publishing} className="v-btn !h-[52px] px-6 text-md max-sm:w-full">
                  {publishing ? t('signature.publishing') : t('signature.publish')}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => void copy()} disabled={!data} className="v-btn mt-4 !h-[52px] w-full text-md">
                <Icon name={copied === 'yes' ? 'check' : 'copy'} size={18} /> {copied === 'yes' ? t('signature.copied') : t('signature.copy')}
              </button>
            )}
            <p role="status" className={copied === 'no' ? 'mt-2 text-center text-md text-red-600 dark:text-red-300' : 'sr-only'}>
              {copied === 'yes' ? t('signature.copied') : copied === 'no' ? t('signature.copyFailed') : ''}
            </p>
          </section>

        <section className="v-panel lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h2 className="text-lg font-semibold text-ink">{t('signature.layout')}</h2>
          <div role="radiogroup" aria-label={t('signature.layout')} className="mt-3 grid grid-cols-3 gap-2">
            {SIGNATURE_LAYOUTS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={options.layout === l}
                onClick={() => choose({ ...options, layout: l })}
                className={`flex flex-col items-center gap-2 rounded-[16px] bg-elevated px-1.5 pb-2.5 pt-3 text-sm max-md:bg-surface ${options.layout === l ? 'font-semibold text-ink ring-2 ring-inset ring-accent' : 'text-muted hover:text-ink'}`}
              >
                <Shape layout={l} />
                {t(`signature.layouts.${l}`)}
              </button>
            ))}
          </div>

          {profile && profile.langs.length > 1 && (
            <>
              <h2 className="mt-6 text-lg font-semibold text-ink">{t('signature.language')}</h2>
              <div className="mt-3 max-md:[&>div]:bg-line">
                <Segments
                  label={t('signature.language')}
                  full
                  options={profile.langs.map((l) => ({ id: l, label: t(`signature.languages.${l}`) }))}
                  value={profile.lang}
                  onChange={(l) => {
                    setLang(l);
                    setCopied(null);
                  }}
                />
              </div>
            </>
          )}

          <h2 className="mt-6 text-lg font-semibold text-ink">{t('signature.show')}</h2>
          <ul className="mt-1 divide-y divide-line">
            {SIGNATURE_PARTS.filter((p) => has?.[p] && !(options.layout === 'line' && WITH_PICTURES.includes(p))).map((p) => (
              <li key={p} className="flex min-h-[52px] items-center justify-between gap-3 text-md text-ink">
                {t(`signature.parts.${p}`)}
                <Toggle on={options.show[p]} label={t(`signature.parts.${p}`)} onChange={() => choose({ ...options, show: { ...options.show, [p]: !options.show[p] } })} />
              </li>
            ))}
          </ul>
          {has && !has.phone && !has.email && (
            <Link href={`/cards/${id}`} className="mt-3 block rounded-[14px] bg-elevated px-4 py-3 text-md leading-relaxed text-accent max-md:bg-surface">
              {t('signature.addContacts')}
            </Link>
          )}
          {(locks?.logo || locks?.colors) && <p className="mt-2 text-sm leading-relaxed text-muted">{t('signature.team')}</p>}
        </section>

          <section className="v-panel min-w-0" data-testid="signature-how">
            <h2 className="text-lg font-semibold text-ink">{t('signature.how')}</h2>
            <div className="mt-3 rounded-[16px] bg-surface p-4 md:hidden">
              <p className="text-md font-semibold text-ink">{t('signature.phoneTitle')}</p>
              <p className="mt-1 text-md leading-relaxed text-muted">{t('signature.phoneBody')}</p>
              <button type="button" onClick={() => void sendLink()} className="v-btn v-btn-ghost mt-3 !h-12 w-full text-md">
                <Icon name={linked ? 'check' : 'send'} size={16} /> {linked ? t('signature.linkCopied') : t('signature.send')}
              </button>
            </div>
            <div className="mt-3 max-md:[&>div]:bg-line">
              <Segments label={t('signature.how')} full options={APPS.map((a) => ({ id: a, label: t(`signature.apps.${a}`) }))} value={app} onChange={setApp} />
            </div>
            <ol className="mt-4 space-y-3">
              {(['1', '2', '3', '4'] as const).map((n) => (
                <li key={`${app}${n}`} className="flex gap-3 text-md leading-relaxed text-ink">
                  <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-accent text-sm font-semibold text-white">{Number(n)}</span>
                  <span className="min-w-0">{t(`signature.steps.${app}.${n}`)}</span>
                </li>
              ))}
            </ol>
            {go && (
              <a href={go.href} target="_blank" rel="noreferrer" className="v-btn v-btn-ghost mt-4 !h-12 text-md max-md:hidden">
                <Icon name="external-link" size={16} /> {t(`signature.${go.label}`)}
              </a>
            )}
            <p className="mt-4 text-sm leading-relaxed text-muted">{t('signature.changes')}</p>
          </section>
      </div>
    </AppShell>
  );
}

/** The parts the short shape has no room for. */
const WITH_PICTURES: SignaturePart[] = ['photo', 'logo', 'socials'];

/** Each shape in small. */
function Shape({ layout }: { layout: SignatureLayout }) {
  const line = (w: string, strong = false) => <span className={`block h-1 rounded-full ${strong ? 'bg-ink/70' : 'bg-line-strong'}`} style={{ width: w }} />;
  if (layout === 'line')
    return (
      <span aria-hidden className="flex h-11 w-[72px] flex-col justify-center gap-1.5">
        {line('80%', true)}
        {line('100%')}
      </span>
    );
  const face = <span className="block shrink-0 rounded-full bg-accent" style={layout === 'side' ? { width: 24, height: 24 } : { width: 16, height: 16 }} />;
  return layout === 'side' ? (
    <span aria-hidden className="flex h-11 w-[72px] items-center gap-2">
      {face}
      <span className="flex flex-1 flex-col gap-1.5 border-s-2 border-accent ps-1.5">
        {line('90%', true)}
        {line('70%')}
        {line('80%')}
      </span>
    </span>
  ) : (
    <span aria-hidden className="flex h-11 w-[72px] flex-col justify-center gap-1.5">
      <span className="flex items-center gap-1.5">
        {face}
        <span className="flex-1">{line('80%', true)}</span>
      </span>
      {line('100%')}
      {line('60%')}
    </span>
  );
}
