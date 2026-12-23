'use client';

import { spacedPhone } from '@/lib/phone-display';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL, type PublicCardAction } from '@/lib/api';
import { resolveAction } from '@/lib/brandIcons';
import { appLink, platformOf } from '@/lib/appLinks';
import { paymentAddress, paymentBrandLine } from '@/lib/paymentBrands';
import { embedUrl, externalUrl, initials, inkStyle, pick, profileAttrs, profileStyle, type ButtonStyle, type ProfileData, type ProfileSection } from '@/lib/profile';
import { fill, profileStrings, type ProfileStrings } from '@/lib/profileI18n';
import { brandInk, shade, textOn } from '@/lib/color';
import { Icon } from '@/components/Icon';
import { VerifiedBadge } from '@/components/Avatar';
import { VMark } from '@/components/brand/VMark';
import { PaymentBrandLogo } from '@/components/brand/PaymentBrandLogo';
import { BrandTile } from '@/components/brand/BrandTile';
import { QRCode } from '@/components/QRCode';
import { Lightbox } from '@/components/Lightbox';
import { Constellation } from '@/components/profile/Constellation';
import { isEmail, useChecks } from '@/lib/validate';
import { keepThisPage } from '@/lib/sw';
import { sendTrack } from '@/lib/track';

function visitorId(): string | undefined {
  try {
    return localStorage.getItem('vertex_visitor') ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * On a phone, a link that belongs to an app (a social network, maps, a meeting,
 * a payment app) opens that app rather than a browser tab; see lib/appLinks.
 */
function openInItsApp(e: React.MouseEvent, href: string) {
  const target = appLink(href, platformOf(navigator.userAgent, navigator.maxTouchPoints));
  if (!target) return;
  e.preventDefault();
  window.location.href = target;
}

/** Best-effort analytics; it must never block what the visitor asked for. */
function track(slug: string, type: 'CLICK' | 'SAVE' | 'SHARE', metadata?: Record<string, unknown>) {
  sendTrack({ slug, type, visitorId: visitorId(), metadata });
}

type MetaItem = { key: string; label: React.ReactNode; icon?: string; dot?: boolean; href?: string; onClick?: (e: React.MouseEvent) => void };

/** The card's first button, when its owner chose one other than saving the number. */
type MainFirst = { label: string; href: string; onClick: (e: React.MouseEvent) => void } | null;

type Resolved = { a: PublicCardAction; href: string; label: string; sub: string; icon: string; color: string; quick: boolean };

export function PublicProfile({
  profile,
  preview = false,
  inline = false,
  query = {},
  onLang,
}: {
  profile: ProfileData;
  /**
   * Rendered inside the Studio: nothing is sent or tracked, links do not
   * navigate, and sheets stay inside the frame instead of the window.
   */
  preview?: boolean;
  /**
   * In the preview, laid out at its full height in the page rather than in a
   * frame that scrolls on its own: on a phone the Studio's card then scrolls
   * with the page, one scroll, never a short card that swallows the swipe.
   */
  inline?: boolean;
  /** The page's own ?p, ?code and ?t, carried into the contact file and leads. */
  query?: { p?: string; code?: string; t?: string };
  /** In the Studio: show the card in another of its languages. */
  onLang?: (lang: 'en' | 'ar') => void;
}) {
  const t = profileStrings(profile.lang);
  const dir = profile.lang === 'ar' ? 'rtl' : 'ltr';
  const [sheet, setSheet] = useState<'share' | 'exchange' | null>(null);
  const [saved, setSaved] = useState(false);
  const [gallery, setGallery] = useState<{ images: string[]; index: number } | null>(null);
  useSendKept(!preview);
  const offline = useKeepForOffline(!preview);

  const links = useMemo<Resolved[]>(
    () =>
      profile.actions
        .map((a) => {
          const r = resolveAction(a, profile.slug);
          if (!r) return null;
          return { a, href: r.href, label: t.labels[r.brand.label] ?? r.brand.label, sub: r.subtitle === r.brand.label ? '' : r.subtitle, icon: r.brand.icon, color: r.brand.color, quick: r.isQuickContact };
        })
        .filter((x): x is Resolved => x !== null),
    [profile.actions, profile.slug, t],
  );
  const quick = links.filter((l) => l.quick);
  // A map link and a written location are one place: the location opens the map too.
  const mapLink = profile.meta.location ? links.find((l) => !l.quick && (l.a.type === 'MAPS' || l.icon === 'map-pin')) : undefined;

  const vq = new URLSearchParams();
  if (query.p) vq.set('p', query.p);
  if (query.code) vq.set('code', query.code);
  // The contact file follows the language on screen.
  if (profile.langs.length > 1) vq.set('lang', profile.lang);

  // The other language, as a link that keeps the rest of the address.
  const other = profile.langs.find((l) => l !== profile.lang);
  const langLink: LangLink = other
    ? {
        lang: other,
        href: `?${new URLSearchParams({ ...(query.p ? { p: query.p } : {}), ...(query.code ? { code: query.code } : {}), ...(query.t ? { t: query.t } : {}), lang: other })}`,
        onClick: preview
          ? (e) => {
              e.preventDefault();
              onLang?.(other);
            }
          : undefined,
      }
    : null;
  // From this site, not the API's, so the phone can keep it with the card (sw.js).
  const vcardUrl = `/c/${profile.slug}/contact.vcf${vq.toString() ? `?${vq}` : ''}`;

  /** In the preview a tap only shows what would happen. */
  const guard = (e: React.MouseEvent) => {
    if (preview) e.preventDefault();
  };
  const onLink = (e: React.MouseEvent, l: Resolved) => {
    if (preview) return e.preventDefault();
    track(profile.slug, 'CLICK', { kind: 'link', type: l.a.type, actionId: l.a.id });
    openInItsApp(e, l.href);
  };

  // Under the name: whether they are free now, and where they are.
  const metaItems: MetaItem[] = [];
  if (profile.meta.available) metaItems.push({ key: 'available', label: profile.meta.available === 'now' ? t.available : profile.meta.available, dot: true });
  if (profile.meta.location) {
    metaItems.push({ key: 'location', label: profile.meta.location, icon: 'map-pin', href: mapLink?.href, onClick: mapLink ? (e) => onLink(e, mapLink) : undefined });
  }
  // The rest of the details, with the About.
  const details: MetaItem[] = [];
  if (profile.meta.languages) details.push({ key: 'languages', label: profile.meta.languages, icon: 'globe' });
  if (profile.meta.responseTime) {
    // The owner may type the time in another language than the card's, so it
    // is isolated to keep the sentence in order.
    const [before, after = ''] = t.respondsIn.split('{{time}}');
    details.push({ key: 'response', label: <>{before}<bdi>{profile.meta.responseTime}</bdi>{after}</>, icon: 'clock' });
  }

  // A short card (a new one, mostly): only a phone, WhatsApp or email. A few
  // logos would leave it half empty, so they are written out instead, number and
  // address included, and the cover gets more room.
  const short = quick.length === links.length && quick.length <= 4 && !profile.about && details.length === 0 && profile.paymentLinks.length === 0 && profile.sections.length === 0;
  const linkStyle = short && !profile.look.linksPicked ? 'rows' : profile.linkStyle;
  const r = profile.look.radius;
  const tile = (l: Resolved, size: number, radius: number) => {
    const own = <BrandTile icon={l.icon} color={l.color} size={size} radius={radius * r} />;
    return profile.look.mono ? <span className="p-mono block" style={{ borderRadius: radius * r }}>{own}</span> : own;
  };
  const bare = short && links.length === 0;
  // The other layouts say where the person is under their name; this one, under the cover.
  const metaBelow = profile.layout === 'classic';
  // "Save the number" where there is one to save.
  const { cta } = profile.look;
  const booking = profile.sections.find((s) => s.type === 'BOOKING' && pick(s.content, 'bookingUrl'));
  const wanted = cta === 'whatsapp' || cta === 'call' ? links.find((l) => l.a.type === (cta === 'call' ? 'CALL' : 'WHATSAPP')) : undefined;
  // What the owner put first; saving the number while that has nothing to open yet.
  const first: MainFirst =
    cta === 'booking' && booking
      ? { label: pick(booking.content, 'buttonLabel') || t.labels['Book a meeting']!, href: externalUrl(pick(booking.content, 'bookingUrl')), onClick: (e) => (preview ? e.preventDefault() : track(profile.slug, 'CLICK', { kind: 'link', type: 'BOOKING' })) }
      : wanted
        ? { label: cta === 'call' ? t.callMe : t.whatsappMe, href: wanted.href, onClick: (e) => onLink(e, wanted) }
        : null;
  const saveLabel = links.some((l) => l.a.type === 'CALL' || l.a.type === 'WHATSAPP') ? t.saveNumber : t.save;

  const onSave = (e: React.MouseEvent) => {
    if (preview) e.preventDefault();
    else track(profile.slug, 'SAVE');
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const body = (
    <>
      {/* In the Studio the card redraws as it is edited, so it does not animate. */}
      <div className={preview ? '' : 'p-rise'}>
        <Header profile={profile} t={t} meta={metaBelow ? [] : metaItems} onShare={() => setSheet('share')} lang={langLink} roomy={short} />
      </div>

      <div className={`flex flex-1 flex-col px-[18px] pb-3 pt-5 ${preview ? '' : 'p-rise'}`} data-testid="profile-panel" data-bare={bare || undefined}>
        {metaBelow && metaItems.length > 0 && (
          <div className="-mt-1 mb-5">
            <Meta items={metaItems} center />
          </div>
        )}

        {links.length > 0 &&
          (linkStyle === 'icons' ? (
            // Like a phone's home screen: each network as its own app, named under it.
            <ul className="flex flex-wrap justify-center gap-y-4">
              {links.map((l) => (
                <li key={l.a.id} className="w-1/4 min-w-0 px-0.5">
                  <a
                    href={l.href}
                    target={/^https?:/.test(l.href) ? '_blank' : undefined}
                    rel="noreferrer"
                    data-edit={`action:${l.a.id}`}
                    onClick={(e) => onLink(e, l)}
                    title={l.sub || l.label}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <span className="transition-transform group-active:scale-95">
                      {tile(l, 62, 15)}
                    </span>
                    <span className="max-w-full truncate text-sm">{l.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : linkStyle === 'large' ? (
            // The logos alone, big enough to be known without their names.
            <ul className="flex flex-wrap justify-center gap-4">
              {links.map((l) => (
                <li key={l.a.id}>
                  <a href={l.href} target={/^https?:/.test(l.href) ? '_blank' : undefined} rel="noreferrer" data-edit={`action:${l.a.id}`} onClick={(e) => onLink(e, l)} aria-label={l.label} title={l.sub || l.label} className="block transition-transform active:scale-95">
                    {tile(l, 80, 20)}
                  </a>
                </li>
              ))}
            </ul>
          ) : linkStyle === 'columns' ? (
            <ul className="grid grid-cols-2 gap-2">
              {links.map((l) => (
                <li key={l.a.id} className="min-w-0">
                  <a href={l.href} target={/^https?:/.test(l.href) ? '_blank' : undefined} rel="noreferrer" data-edit={`action:${l.a.id}`} onClick={(e) => onLink(e, l)} className="flex h-[60px] items-center gap-2.5 rounded-[calc(17px*var(--p-r,1))] bg-[var(--p-panel)] px-2.5 transition-transform active:scale-[0.98]">
                    {tile(l, 40, 11)}
                    <span className="min-w-0 truncate text-base font-medium">{l.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : linkStyle === 'buttons' ? (
            <ul className="space-y-2.5">
              {links.map((l) => (
                <li key={l.a.id}>
                  <a
                    href={l.href}
                    target={/^https?:/.test(l.href) ? '_blank' : undefined}
                    rel="noreferrer"
                    data-edit={`action:${l.a.id}`}
                    onClick={(e) => onLink(e, l)}
                    className="flex h-[60px] w-full items-center gap-3 rounded-[calc(17px*var(--p-r,1))] bg-[var(--p-panel)] px-2.5 transition-transform active:scale-[0.99]"
                  >
                    {tile(l, 42, 11)}
                    {/* Centred on the whole button: the end padding matches the tile. */}
                    <span className="min-w-0 flex-1 truncate pe-[54px] text-center text-md font-semibold">{l.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-1">
              {links.map((l) => (
                <Row
                  key={l.a.id}
                  href={l.href}
                  edit={`action:${l.a.id}`}
                  onClick={(e) => onLink(e, l)}
                  icon={tile(l, 50, 13)}
                  label={l.label}
                  sub={l.quick ? spacedPhone(l.sub) : l.sub}
                />
              ))}
            </ul>
          ))}

        {/* Sending their number stays on the card when its first button does something else. */}
        {first && (
          <button type="button" data-edit="main" onClick={() => setSheet('exchange')} className="mt-4 flex h-[52px] w-full items-center justify-center rounded-[calc(17px*var(--p-r,1))] bg-[var(--p-panel)] px-3 text-md font-medium">
            <span className="truncate">{t.exchangeCta}</span>
          </button>
        )}

        <WalletButtons profile={profile} t={t} query={vq.toString()} preview={preview} />

        {(profile.about || details.length > 0) && (
          <Block title={t.about} edit="about">
            <About text={profile.about} details={details} t={t} />
          </Block>
        )}

        {profile.paymentLinks.length > 0 && (
          <Block title={t.payments} edit="payments">
            <List>
              {profile.paymentLinks.map((p) => (
                <PaymentRow
                  key={p.id}
                  link={p}
                  t={t}
                  onOpen={(e) => {
                    if (preview) return e.preventDefault();
                    track(profile.slug, 'CLICK', { kind: 'payment', platform: p.platform, paymentLinkId: p.id, identity: profile.profileName });
                    // A payment app's link (InstaPay, PayPal) goes straight to its app on a phone.
                    openInItsApp(e, p.url);
                  }}
                />
              ))}
            </List>
          </Block>
        )}

        {profile.sections.map((s) => (
          <SectionBlock
            key={s.id}
            section={s}
            t={t}
            guard={guard}
            onOpenImage={(images, index) => !preview && setGallery({ images, index })}
          />
        ))}

        {/* At the foot of the screen, however short the card. */}
        <footer className="mt-auto flex justify-center pt-8">
          <a href="/" onClick={guard} className="flex min-h-[44px] items-center gap-1.5 text-sm text-[var(--p-faint)]">
            <VMark size={13} />
            {t.makeOwn}
          </a>
        </footer>
      </div>

      <MainActions t={t} label={saveLabel} saved={saved} vcardUrl={vcardUrl} onSave={onSave} onExchange={() => setSheet('exchange')} stay={!inline} first={first} look={profile.look.buttons} />
    </>
  );

  return (
    <div dir={dir} data-card-dir={dir} lang={profile.lang} style={profileStyle(profile)} {...profileAttrs(profile)} className={`relative bg-[var(--p-surface)] text-[var(--p-fg)] ${
        // A phone's screen is filled, whatever the card holds; from sm up it is a card, as tall as it is.
        preview && !inline ? 'h-full overflow-hidden' : `flex flex-col ${preview ? '' : 'min-h-[100dvh] sm:min-h-0'}`
      }`}>
      {preview && !inline ? (
        <div data-card-scroll className="no-scrollbar relative h-full overflow-y-auto">
          <div className="flex min-h-full flex-col">{body}</div>
        </div>
      ) : (
        body
      )}

      {offline && (
        <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
          <p className="flex max-w-md items-center gap-2 rounded-full bg-[#17171a]/90 px-3.5 py-2 text-sm text-white shadow-lg backdrop-blur">
            <Icon name="wifi-off" size={14} />
            <span>{t.offlineCopy}</span>
          </p>
        </div>
      )}

      <BottomSheet open={sheet === 'share'} onClose={() => setSheet(null)} contained={preview} title={t.shareTitle} closeLabel={t.close}>
        <ShareBody slug={profile.slug} name={profile.name} t={t} preview={preview} />
      </BottomSheet>
      <BottomSheet open={sheet === 'exchange'} onClose={() => setSheet(null)} contained={preview} title={fill(t.exchangeTitle, { name: profile.name })} closeLabel={t.close}>
        <ExchangeBody profile={profile} t={t} preview={preview} tagUid={query.t} vcardUrl={vcardUrl} />
      </BottomSheet>

      {gallery && <Lightbox images={gallery.images} startIndex={gallery.index} onClose={() => setGallery(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------------- */

/**
 * What a visitor came for: keeping the number. Beside it, sending theirs. The
 * two stay at the foot of the screen however far the card is scrolled, except
 * in the phone's editor (`stay` off), whose own bar is there.
 */
function MainActions({
  t,
  label,
  saved,
  vcardUrl,
  onSave,
  onExchange,
  stay,
  first,
  look,
}: {
  t: ProfileStrings;
  label: string;
  saved: boolean;
  vcardUrl: string;
  onSave: (e: React.MouseEvent) => void;
  onExchange: () => void;
  stay: boolean;
  /** What stands first when it is not saving the number, which then comes second. */
  first: MainFirst;
  look: ButtonStyle;
}) {
  const round = look === 'pill' ? 'rounded-full' : 'rounded-[calc(17px*var(--p-r,1))]';
  const button = `flex h-14 min-w-0 items-center justify-center gap-2 px-3 transition-opacity active:opacity-85 ${round}`;
  const strong = `${button} text-lg font-semibold ${look === 'outline' ? 'shadow-[inset_0_0_0_2.5px_var(--p-accent)]' : 'bg-[var(--p-accent)] text-[var(--p-on-accent)]'}`;
  const quiet = `${button} text-md font-medium ${look === 'outline' ? 'shadow-[inset_0_0_0_1.5px_var(--p-line-strong)]' : 'bg-[var(--p-panel)]'}`;
  const save = (className: string) => (
    <a href={vcardUrl} onClick={onSave} className={className}>
      {saved && <Icon name="check" size={18} className="shrink-0" />}
      <span className="truncate">{saved ? t.saved : label}</span>
    </a>
  );
  return (
    <div data-edit="main" className={`${stay ? 'sticky bottom-0' : ''} z-20 grid gap-2 bg-[var(--p-surface)] px-[18px] pb-[max(16px,env(safe-area-inset-bottom))] pt-3 ${look === 'stacked' ? '' : 'grid-cols-[1.25fr_1fr]'}`}>
      {first ? (
        <a href={first.href} onClick={first.onClick} target={/^https?:/.test(first.href) ? '_blank' : undefined} rel="noreferrer" className={strong} data-testid="card-first">
          <span className="truncate">{first.label}</span>
        </a>
      ) : (
        save(strong)
      )}
      {first ? (
        save(quiet)
      ) : (
        <button onClick={onExchange} className={quiet}>
          <span className="truncate">{t.exchangeCta}</span>
        </button>
      )}
    </div>
  );
}

/** A payment link: its brand, its address to copy when it has one, and a way to open it. */
function PaymentRow({ link, t, onOpen }: { link: ProfileData['paymentLinks'][number]; t: ProfileStrings; onOpen: (e: React.MouseEvent) => void }) {
  const [copied, setCopied] = useState(false);
  const address = paymentAddress(link.platform, link.url);
  const sub = address || link.description || paymentBrandLine(link.platform, link.displayName);
  return (
    <li className="flex min-h-[70px] items-center gap-3.5 px-3 py-3">
      <PaymentBrandLogo platform={link.platform} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-md font-semibold">{link.displayName}</span>
        {sub && (
          <span dir={address ? 'ltr' : undefined} className={`block truncate text-sm text-[var(--p-faint)] ${address ? 'text-start card-rtl:text-right' : ''}`}>
            {sub}
          </span>
        )}
      </span>
      {address && (
        <button
          onClick={() => {
            void navigator.clipboard?.writeText(address).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            });
          }}
          aria-label={copied ? t.copied : `${t.copy} ${address}`}
          title={copied ? t.copied : t.copy}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${copied ? 'bg-[#22a06b]/10 text-[#22a06b]' : 'bg-[var(--p-elevated)] text-[var(--p-muted)]'}`}
        >
          <Icon name={copied ? 'check' : 'copy'} size={15} />
        </button>
      )}
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        onClick={onOpen}
        aria-label={link.displayName}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--p-elevated)] text-[var(--p-muted)]"
      >
        <Icon name="external-link" size={14} className="card-rtl:-scale-x-100" />
      </a>
    </li>
  );
}

/**
 * Add the card to the phone's wallet. Each phone gets its own wallet (Apple on
 * an iPhone or Mac, Google on Android); anything else sees both. Decided after
 * load, since the server cannot know the device.
 */
function WalletButtons({ profile, t, query, preview }: { profile: ProfileData; t: ProfileStrings; query: string; preview: boolean }) {
  const [device, setDevice] = useState<'apple' | 'android' | 'other' | null>(null);
  useEffect(() => {
    const ua = navigator.userAgent;
    setDevice(/iPhone|iPad|iPod|Macintosh/.test(ua) ? 'apple' : /Android/.test(ua) ? 'android' : 'other');
  }, []);
  if (!device) return null;
  const apple = profile.wallet.apple && device !== 'android';
  const google = profile.wallet.google && device !== 'apple';
  if (!apple && !google) return null;

  const href = (kind: 'apple' | 'google') => `${API_URL}/c/${profile.slug}/wallet/${kind}${query ? `?${query}` : ''}`;
  const onClick = (e: React.MouseEvent, via: string) => {
    if (preview) return e.preventDefault();
    track(profile.slug, 'SAVE', { via });
  };
  const button = 'flex h-11 min-w-0 items-center justify-center gap-2 rounded-[calc(15px*var(--p-r,1))] bg-[#0b0b0e] px-3 text-base font-medium text-white transition-opacity active:opacity-85';
  return (
    // One above the other: side by side, the names would be cut short.
    <div className="mt-5 flex flex-col gap-2">
      {apple && (
        <a href={href('apple')} onClick={(e) => onClick(e, 'apple-wallet')} className={button}>
          <Icon name="wallet" size={16} />
          <span className="truncate">{t.addToAppleWallet}</span>
        </a>
      )}
      {google && (
        <a href={href('google')} onClick={(e) => onClick(e, 'google-wallet')} rel="noreferrer" className={button}>
          <Icon name="wallet" size={16} />
          <span className="truncate">{t.addToGoogleWallet}</span>
        </a>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * The top of the card: one of four layouts
 * ------------------------------------------------------------------------- */

function Header({ profile, t, meta, onShare, lang, roomy }: { profile: ProfileData; t: ProfileStrings; meta: MetaItem[]; onShare: () => void; lang: LangLink; /** A short card: a taller cover and a bigger photo. */ roomy: boolean }) {
  switch (profile.layout) {
    case 'centered':
      return (
        <>
          {/* The cover as a card of its own, inset from the edges. */}
          <div className="px-3.5 pt-3.5">
            <div className="relative overflow-hidden rounded-[calc(22px*var(--p-r,1))]" style={{ height: profile.look.coverH ?? (roomy ? 204 : 164) }}>
              <CoverArt profile={profile} />
              <Greeting text={profile.greeting} className="bottom-[62px]" />
              <CoverChrome profile={profile} t={t} onShare={onShare} lang={lang} />
            </div>
          </div>
          <div className="flex flex-col items-center px-5 text-center">
            <div className="-mt-[62px]">
              <Avatar profile={profile} size={120} t={t} />
            </div>
            <Identity profile={profile} t={t} meta={meta} center large={roomy} />
          </div>
        </>
      );

    case 'spotlight': {
      // The photo is the cover; without one, the cover art with the initials.
      const photo = profile.avatar || profile.coverImage;
      return (
        <>
          <div className="relative overflow-hidden bg-[#0b0b0e]" style={{ height: profile.look.coverH ?? 380 }}>
            {photo ? (
              <Photo src={photo} look={profile.look} alt={profile.avatar ? profile.name : ''} />
            ) : (
              <>
                <CoverArt profile={profile} />
                <span aria-hidden className="absolute inset-x-0 top-[26%] text-center text-[96px] font-semibold leading-none tracking-[-0.04em] text-white/25">
                  {initials(profile.name)}
                </span>
              </>
            )}
            <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black/80 via-black/40 to-transparent" aria-hidden />
            <CoverChrome profile={profile} t={t} onShare={onShare} lang={lang} />
            <div className="absolute inset-x-0 bottom-0 px-5 pb-5 text-white">
              {/* The photo is the cover here, so the badge stays by the name. */}
              <Name profile={profile} t={t} className="text-4xl" badge />
              {profile.title && <p data-edit="identity" className="mt-1 text-md leading-snug text-white/80">{profile.title}</p>}
              <Company profile={profile} className="mt-2 text-white/90" />
            </div>
          </div>
          {meta.length > 0 && (
            <div className="px-5">
              <Meta items={meta} />
            </div>
          )}
        </>
      );
    }

    case 'minimal':
      return (
        <div className="px-5 pt-5">
          <div className="flex h-10 items-center justify-between gap-3">
            {profile.brand ? (
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-[var(--p-muted)]">
                <BrandMark brand={profile.brand} size={24} />
                <span className="truncate">{profile.brand.name}</span>
              </span>
            ) : profile.profileName ? (
              <span className="truncate text-sm font-medium text-[var(--p-muted)]">{profile.profileName}</span>
            ) : (
              <span />
            )}
            <div className="flex shrink-0 items-center gap-2">
              <LangSwitch lang={lang} className="text-[var(--p-muted)] ring-1 ring-inset ring-[var(--p-line-strong)] active:bg-[var(--p-elevated)]" />
              <button
                onClick={onShare}
                aria-label={t.share}
                title={t.share}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--p-muted)] ring-1 ring-inset ring-[var(--p-line-strong)] transition-colors active:bg-[var(--p-elevated)]"
              >
                <Icon name="share" size={16} />
              </button>
            </div>
          </div>
          <div className="mt-8 flex items-center gap-4">
            <Avatar profile={profile} size={76} ring={false} t={t} />
            <div className="min-w-0 flex-1">
              <Name profile={profile} t={t} className="text-3xl" />
              {profile.title && <p data-edit="identity" className="mt-0.5 text-base leading-snug text-[var(--p-muted)]">{profile.title}</p>}
            </div>
          </div>
          {/* Shown at the top already; here only when it is a different name. */}
          {profile.company && profile.company !== profile.brand?.name && <Company profile={profile} noLogo className="mt-3" />}
          <span className="mt-5 block h-[3px] w-10 rounded-full bg-[var(--p-accent)]" aria-hidden />
          <Meta items={meta} />
        </div>
      );

    case 'banner':
    case 'split':
      return (
        <>
          <OnPanel profile={profile} t={t} onShare={onShare} lang={lang} raised={profile.layout === 'banner'} />
          {meta.length > 0 && (
            <div className="px-5">
              <Meta items={meta} center />
            </div>
          )}
        </>
      );

    default:
      return <Cover profile={profile} t={t} onShare={onShare} lang={lang} roomy={roomy} />;
  }
}

/** What the name stands on, over a photo. */
const PANEL: Record<ProfileData['look']['panel'], string> = {
  glass: 'bg-[#0f141c]/60 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)] backdrop-blur-xl backdrop-saturate-150',
  light: 'bg-white/95 text-[#14171c]',
  brand: 'bg-[var(--p-accent2)] text-[var(--p-on-accent2)]',
  none: 'text-white',
};

/**
 * The name on a panel of the card's colour: standing over the cover's foot
 * (`raised`), or filling the width under it.
 */
function OnPanel({ profile, t, onShare, lang, raised }: { profile: ProfileData; t: ProfileStrings; onShare: () => void; lang: LangLink; raised: boolean }) {
  const company = profile.company || profile.brand?.name;
  const mark = profile.brand?.logo && profile.avatar ? profile.brand : null;
  return (
    <>
      <div className={`relative overflow-hidden ${raised ? 'rounded-b-[calc(30px*var(--p-r,1))]' : ''}`} style={{ height: profile.look.coverH ?? (raised ? 300 : 240) }}>
        <CoverArt profile={profile} />
        <CoverChrome profile={profile} t={t} onShare={onShare} lang={lang} />
        <Greeting text={profile.greeting} className="h-14" />
      </div>
      <div className={`relative flex items-center gap-3.5 bg-[var(--p-accent2)] text-[var(--p-on-accent2)] ${raised ? '-mt-[54px] mx-4 rounded-[calc(26px*var(--p-r,1))] p-5' : 'px-6 py-6'}`}>
        <div className="min-w-0 flex-1">
          <Name profile={profile} t={t} className="text-3xl [text-wrap:balance]" badge />
          {profile.title && <p data-edit="identity" className="mt-0.5 text-md leading-snug">{profile.title}</p>}
          {company && (
            <p data-edit="identity" className="mt-0.5 flex min-w-0 items-center gap-2 text-base opacity-85">
              {mark && <BrandMark brand={mark} size={20} />}
              <span className="min-w-0 truncate">{company}</span>
            </p>
          )}
        </div>
        <CoverMark profile={profile} size={76} />
      </div>
    </>
  );
}

/**
 * The card's own look, made to suit a property company and a photographer
 * alike: the cover is their photo, with who they are on a dark glass panel over
 * it, or their colour, with who they are written straight on it. Nothing else
 * changes between the two, so the owner's choice is only which.
 */
function Cover({ profile, t, onShare, lang, roomy }: { profile: ProfileData; t: ProfileStrings; onShare: () => void; lang: LangLink; roomy: boolean }) {
  const company = profile.company || profile.brand?.name;
  // The photo or logo on the tile; a logo already there is not said twice.
  const mark = profile.brand?.logo && profile.avatar ? profile.brand : null;
  const line = (className: string) =>
    company && (
      <p data-edit="identity" className={`flex min-w-0 items-center gap-2 ${className}`}>
        {mark && <BrandMark brand={mark} size={20} />}
        <span className="min-w-0 truncate">{company}</span>
      </p>
    );

  const { look } = profile;
  if (profile.coverImage) {
    return (
      <div className="relative overflow-hidden rounded-b-[calc(30px*var(--p-r,1))] bg-[#0f141c]" style={{ height: look.coverH ?? (roomy ? 440 : 400) }}>
        <CoverArt profile={profile} />
        {look.panel === 'none' && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-t from-black/75 to-transparent" />}
        <CoverChrome profile={profile} t={t} onShare={onShare} lang={lang} />
        <Greeting text={profile.greeting} className="h-14" />
        <div className={`absolute inset-x-3.5 bottom-3.5 flex items-center gap-3 rounded-[calc(24px*var(--p-r,1))] px-[18px] py-4 ${PANEL[look.panel]}`}>
          <div className="min-w-0 flex-1">
            <Name profile={profile} t={t} className="text-4xl [text-wrap:balance]" badge />
            {profile.title && <p data-edit="identity" className="mt-0.5 text-lg leading-snug">{profile.title}</p>}
            {line('mt-0.5 text-md opacity-85')}
          </div>
          <CoverMark profile={profile} size={profile.avatar ? 72 : 60} />
        </div>
      </div>
    );
  }

  const night = profile.coverStyle === 'constellation';
  const ink = night ? '#ffffff' : textOn(profile.accent);
  return (
    <div className={`relative flex flex-col items-start overflow-hidden rounded-b-[calc(30px*var(--p-r,1))] px-6 pb-6 pt-5`} style={{ color: ink, minHeight: look.coverH ?? (roomy ? 316 : 300) }}>
      <CoverArt profile={profile} />
      <CoverChrome profile={profile} t={t} onShare={onShare} lang={lang} ink={ink} />
      {/* The logo is on the corner already; without a photo there is nothing more to show here. */}
      {look.logoTag && profile.brand?.logo && !profile.avatar ? <span className="h-14" /> : <CoverMark profile={profile} size={profile.avatar ? 92 : 60} on={ink} />}
      <div className="relative mt-auto w-full min-w-0 pt-9">
        {profile.greeting && (
          <p dir="auto" data-edit="details" className="mb-2 line-clamp-2 text-lg">
            {profile.greeting}
          </p>
        )}
        <Name profile={profile} t={t} className={`[text-wrap:balance] ${profile.name.length > 18 ? 'text-5xl' : 'text-[40px]'}`} badge />
        {profile.title && <p data-edit="identity" className="mt-1.5 text-xl leading-snug">{profile.title}</p>}
        {line('mt-1 text-md opacity-85')}
      </div>
    </div>
  );
}

/** The person's photo, else their company's logo, else their initials, on the cover. */
function CoverMark({ profile, size, on }: { profile: ProfileData; size: number; /** The writing's colour, on a plain cover. */ on?: string }) {
  const picture = profile.avatar || profile.brand?.logo || '';
  // White on a deep cover, near-black on a pale one, so the tile always stands out.
  const dark = on !== undefined && on !== '#ffffff';
  const text = initials(profile.name);
  return (
    <span data-edit="photo" className="relative inline-flex shrink-0">
      <span
        className="flex items-center justify-center overflow-hidden font-semibold"
        style={{
          width: size,
          height: size,
          borderRadius: profile.look.photoShape === 'circle' ? '50%' : profile.look.photoShape === 'square' ? 6 : Math.round(size * 0.27 * profile.look.radius),
          background: picture || !dark ? '#ffffff' : '#14171c',
          color: dark ? profile.accent : brandInk(profile.accent, 'light'),
          fontSize: Math.round(size * (text.length > 1 ? 0.36 : 0.46)),
        }}
      >
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt={profile.avatar ? profile.name : ''} className={`h-full w-full ${profile.avatar ? 'object-cover' : 'object-contain p-1'}`} />
        ) : (
          text
        )}
      </span>
    </span>
  );
}

/** Name, title, company and details, under the photo. */
function Identity({ profile, t, meta, center = false, large = false }: { profile: ProfileData; t: ProfileStrings; meta: MetaItem[]; center?: boolean; large?: boolean }) {
  return (
    <div className={center ? 'flex flex-col items-center' : ''}>
      <Name profile={profile} t={t} className={large ? 'mt-4 text-4xl' : 'mt-3 text-3xl'} />
      {profile.title && <p data-edit="identity" className="mt-1 text-md leading-snug text-[var(--p-muted)]">{profile.title}</p>}
      <Company profile={profile} className="mt-2.5" />
      <Meta items={meta} center={center} />
    </div>
  );
}

function Name({ profile, t, className = '', badge = false }: { profile: ProfileData; t: ProfileStrings; className?: string; badge?: boolean }) {
  return (
    <h1 data-edit="identity" style={profile.look.nameSize ? { fontSize: profile.look.nameSize } : undefined} className={`break-words font-semibold leading-tight tracking-[-0.02em] card-rtl:tracking-normal ${className}`}>
      {profile.name}
      {/* Inline, so a name that wraps keeps the badge beside its last word. */}
      {badge && profile.verified && (
        <span title={t.verified} className="ms-2 inline-flex rounded-full bg-white p-[1.5px] align-[-0.08em]">
          {/* On white, so the blue reads on a blue cover too. */}
          <VerifiedBadge size={20} absolute={false} />
        </span>
      )}
    </h1>
  );
}

/** The company, with the workspace's logo beside it when there is one. */
function Company({ profile, className = '', noLogo = false }: { profile: ProfileData; className?: string; noLogo?: boolean }) {
  const name = profile.company || profile.brand?.name;
  if (!name) return null;
  const logo = !noLogo && profile.brand?.logo ? profile.brand : null;
  return (
    <p data-edit="identity" className={`flex min-w-0 items-center gap-2 text-base font-medium ${className}`}>
      {logo ? <BrandMark brand={logo} size={22} /> : <Icon name="briefcase" size={15} className="shrink-0 opacity-60" />}
      <span className="min-w-0 truncate">{name}</span>
    </p>
  );
}

function BrandMark({ brand, size }: { brand: { name: string; logo: string | null }; size: number }) {
  if (!brand.logo) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        className="flex shrink-0 items-center justify-center rounded-[calc(7px*var(--p-r,1))] bg-[var(--p-accent)] font-semibold text-[var(--p-on-accent)]"
      >
        {initials(brand.name)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brand.logo} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-[calc(7px*var(--p-r,1))] bg-white object-contain ring-1 ring-inset ring-black/10" />
  );
}

function Meta({ items, center = false }: { items: MetaItem[]; center?: boolean }) {
  if (!items.length) return null;
  return (
    <ul data-edit="details" className={`mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-[var(--p-muted)] ${center ? 'justify-center' : ''}`}>
      {items.map((m) => (
        <li key={m.key} className="flex items-center gap-1.5">
          {m.dot ? <span className="h-2 w-2 rounded-full bg-[#22a06b]" aria-hidden /> : <Icon name={m.icon!} size={14} className="text-[var(--p-faint)]" />}
          {/* One item, so the flex gap does not split a sentence. */}
          {m.href ? (
            <a href={m.href} onClick={m.onClick} target="_blank" rel="noreferrer" className="underline decoration-[var(--p-line-strong)] decoration-1 underline-offset-4">
              {m.label}
            </a>
          ) : (
            <span>{m.label}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The cover's picture or pattern, filling its box; in the Studio, tapped to change it. */
function CoverArt({ profile }: { profile: ProfileData }) {
  return (
    <div className="absolute inset-0" data-edit="cover">
      <CoverFill profile={profile} />
    </div>
  );
}

/** A photo filling the cover: the part of it the owner chose, as dark as they want it. */
function Photo({ src, look, alt = '' }: { src: string; look: ProfileData['look']; alt?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" style={look.coverPos === 50 ? undefined : { objectPosition: `50% ${look.coverPos}%` }} />
      {look.coverDim > 0 && <span aria-hidden className="absolute inset-0 bg-black" style={{ opacity: look.coverDim / 100 }} />}
    </>
  );
}

/** A small drawing repeated over the cover, in the colour its writing takes. */
const REPEATS: Record<'dots' | 'waves' | 'grid', (ink: string) => string> = {
  dots: (ink) => `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><circle cx='7' cy='7' r='2.6' fill='${ink}' fill-opacity='.26'/></svg>`,
  waves: (ink) => `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='34'><path d='M0 17q30-24 60 0t60 0' fill='none' stroke='${ink}' stroke-opacity='.2' stroke-width='2.5'/></svg>`,
  grid: (ink) => `<svg xmlns='http://www.w3.org/2000/svg' width='54' height='54'><path d='M0 0h27v27H0zM27 27h27v27H27z' fill='${ink}' fill-opacity='.09'/></svg>`,
};

function CoverFill({ profile }: { profile: ProfileData }) {
  const a = profile.accent;
  if (profile.coverImage && profile.layout !== 'spotlight') {
    // eslint-disable-next-line @next/next/no-img-element
    return <Photo src={profile.coverImage} look={profile.look} />;
  }
  switch (profile.coverStyle) {
    case 'constellation':
      return (
        <div className="absolute inset-0 bg-[#0b0b0e]">
          <Constellation className="absolute inset-0 h-full w-full opacity-70" />
          <div className="absolute inset-0" style={{ background: `radial-gradient(80% 120% at 85% 0%, ${a}40, transparent 70%)` }} />
        </div>
      );
    case 'dots':
    case 'waves':
    case 'grid':
      return <div className="absolute inset-0" style={{ backgroundColor: a, backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(REPEATS[profile.coverStyle](textOn(a)))}")` }} />;
    case 'logo':
      return (
        <div className="absolute inset-0" style={{ background: a }}>
          {profile.brand?.mark && (
            <span
              aria-hidden
              className="absolute inset-0 opacity-25"
              style={{ background: textOn(a), maskImage: `url(${JSON.stringify(profile.brand.mark)})`, maskSize: '58%', maskPosition: 'center', maskRepeat: 'no-repeat' }}
            />
          )}
        </div>
      );
    case 'mesh':
      // Soft light pooling from two corners.
      return (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(60% 90% at 12% 10%, ${shade(a, 45)}, transparent 70%), radial-gradient(70% 100% at 95% 100%, ${shade(a, -45)}, transparent 70%), ${a}`,
          }}
        />
      );
    case 'lines':
      return (
        <div
          className="absolute inset-0"
          style={{
            background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 14px), linear-gradient(160deg, ${shade(a, 10)}, ${shade(a, -30)})`,
          }}
        />
      );
    default:
      return <div className="absolute inset-0" style={{ background: a }} />;
  }
}

/** The owner's line on the cover, centred in the space the photo leaves. */
function Greeting({ text, className }: { text: string; className: string }) {
  if (!text) return null;
  return (
    <p
      dir="auto"
      data-edit="details"
      className={`absolute inset-x-0 top-14 flex items-center justify-center px-8 text-center text-xl font-semibold leading-snug text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.3)] ${className}`}
    >
      <span className="line-clamp-2">{text}</span>
    </p>
  );
}

/** The profile tag and the share button, over a cover. */
function CoverChrome({ profile, t, onShare, lang, ink }: { profile: ProfileData; t: ProfileStrings; onShare: () => void; lang: LangLink; /** On a plain cover, its writing's colour: the buttons take it. */ ink?: string }) {
  const chip = ink ? (ink === '#ffffff' ? 'bg-white/15 active:bg-white/25' : 'bg-black/10 active:bg-black/15') : 'bg-black/35 text-white backdrop-blur-md active:bg-black/45';
  return (
    <>
      {profile.profileName && (
        <span className={`absolute flex h-8 max-w-[45%] items-center gap-1.5 rounded-[calc(11px*var(--p-r,1))] px-3 text-xs font-medium ${ink ? 'end-4 top-[68px]' : 'start-4 top-4'} ${chip}`}>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden />
          <span className="truncate">{profile.profileName}</span>
        </span>
      )}
      {profile.look.logoTag && profile.brand?.logo && (
        <span data-edit="cover" className={`absolute start-4 flex h-14 w-14 items-center justify-center overflow-hidden rounded-[calc(16px*var(--p-r,1))] bg-white p-1.5 ${profile.profileName && !ink ? 'top-14' : 'top-4'}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={profile.brand.logo} alt={profile.brand.name} className="max-h-full max-w-full object-contain" />
        </span>
      )}
      <div className="absolute end-4 top-4 flex items-center gap-2">
        <LangSwitch lang={lang} className={chip} />
        <button
          onClick={onShare}
          aria-label={t.share}
          title={t.share}
          // In the studio, where the card is sent from its own bar, this is the way to the cover.
          data-edit="cover"
          className={`flex h-11 w-11 items-center justify-center rounded-[calc(15px*var(--p-r,1))] transition-colors ${chip}`}
        >
          <Icon name="share" size={17} />
        </button>
      </div>
    </>
  );
}

/** The card's other language, when it has one: where it is and how to name it. */
type LangLink = { lang: 'en' | 'ar'; href: string; onClick?: (e: React.MouseEvent) => void } | null;

/** "العربية" on the English card, "English" on the Arabic one. */
function LangSwitch({ lang, className }: { lang: LangLink; className: string }) {
  if (!lang) return null;
  const label = lang.lang === 'ar' ? 'العربية' : 'English';
  return (
    <a
      href={lang.href}
      onClick={lang.onClick}
      hrefLang={lang.lang}
      data-lang-switch
      lang={lang.lang}
      dir={lang.lang === 'ar' ? 'rtl' : 'ltr'}
      className={`flex h-11 items-center rounded-[calc(15px*var(--p-r,1))] px-3.5 text-sm font-medium transition-colors ${className}`}
    >
      {label}
    </a>
  );
}

function Avatar({ profile, size, ring = true, t }: { profile: ProfileData; size: number; ring?: boolean; t: ProfileStrings }) {
  const shape = profile.circle ? 'rounded-full' : profile.look.photoShape === 'square' ? 'rounded-[6px]' : size > 80 ? 'rounded-[calc(24px*var(--p-r,1))]' : 'rounded-[calc(20px*var(--p-r,1))]';
  const text = initials(profile.name);
  // Without a photo of their own, the company's logo, as on the cover; else their initials.
  const logo = !profile.avatar && profile.layout === 'centered' ? profile.brand?.logo : null;
  // A round photo's corner is further in than a square one's.
  const inset = profile.circle ? Math.round(size * 0.02) : -Math.round(size * 0.04);
  return (
    <span className="relative inline-flex shrink-0" data-edit="photo">
      <span
        className={`relative flex shrink-0 items-center justify-center overflow-hidden font-semibold tracking-[-0.02em] ${profile.avatar || logo ? '' : 'p-ink'} ${ring ? 'ring-4 ring-[var(--p-surface)]' : ''} ${shape}`}
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * (text.length > 1 ? 0.34 : 0.4)),
          background: logo
            ? '#ffffff'
            : profile.avatar
            ? 'var(--p-elevated)'
            : 'linear-gradient(145deg, rgb(var(--p-accent-ch) / 0.08), rgb(var(--p-accent-ch) / 0.2)), var(--p-surface)',
          ...(profile.avatar ? {} : inkStyle(profile.accent, profile.mode)),
        }}
      >
        {profile.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatar} alt={profile.name} className="h-full w-full object-cover" />
        ) : logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="h-full w-full object-contain p-[16%]" />
        ) : (
          text
        )}
      </span>
      {/* Verified: on the photo's bottom corner, as social profiles show it, ringed so it reads on any picture. */}
      {profile.verified && (
        <span
          title={t.verified}
          className="absolute flex items-center justify-center rounded-full bg-[var(--p-surface)]"
          style={{ padding: Math.max(2, Math.round(size * 0.025)), bottom: inset, insetInlineEnd: inset }}
        >
          <VerifiedBadge size={Math.max(20, Math.round(size * 0.22))} absolute={false} />
        </span>
      )}
    </span>
  );
}

function Block({ title, children, edit }: { title?: string; children: React.ReactNode; edit?: string }) {
  return (
    <section className="mt-7" data-edit={edit}>
      {title && <h2 className="mb-3 text-xl font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="overflow-hidden rounded-[calc(20px*var(--p-r,1))] bg-[var(--p-panel)] py-1">{children}</ul>;
}

function Tile({ children }: { children: React.ReactNode }) {
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[calc(11px*var(--p-r,1))] bg-[var(--p-surface)]">{children}</span>;
}

function Row({
  href,
  onClick,
  icon,
  label,
  sub,
  rel = 'noreferrer',
  plainSub = false,
  edit,
}: {
  /** In the Studio's edit-on-the-card view, what a tap on the row opens. */
  edit?: string;
  href: string;
  onClick: (e: React.MouseEvent) => void;
  icon: React.ReactNode;
  label: string;
  sub?: string;
  rel?: string;
  /** A description rather than an address, so it keeps the reading direction. */
  plainSub?: boolean;
}) {
  const external = /^https?:/.test(href);
  return (
    <li>
      <a
        data-edit={edit}
        href={href}
        target={external ? '_blank' : undefined}
        rel={rel}
        onClick={onClick}
        className="flex min-h-[62px] items-center gap-3.5 rounded-[calc(17px*var(--p-r,1))] py-1.5 transition-colors active:bg-[var(--p-elevated)]"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-md font-semibold">{label}</span>
          {sub && (
            <span dir={plainSub ? undefined : 'ltr'} className={`block truncate text-sm text-[var(--p-faint)] ${plainSub ? '' : 'text-start card-rtl:text-right'}`}>
              {sub}
            </span>
          )}
        </span>
        <Icon name="chevron-down" size={18} className="shrink-0 -rotate-90 text-[var(--p-faint)] card-rtl:rotate-90" />
      </a>
    </li>
  );
}

function About({ text, details = [], t }: { text: string; details?: MetaItem[]; t: ProfileStrings }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 220 || text.split('\n').length > 4;
  return (
    <div>
      {text && <p dir="auto" className={`whitespace-pre-line text-lg leading-[1.7] text-[var(--p-muted)] ${!open && long ? 'line-clamp-4' : ''}`}>{text}</p>}
      {long && (
        <button onClick={() => setOpen((o) => !o)} className="mt-1.5 min-h-[44px] text-base font-medium text-[var(--p-accent)]">
          {open ? t.showLess : t.readMore}
        </button>
      )}
      {/* Languages and how fast they reply, under the words. */}
      {details.length > 0 && (
        <ul className={`space-y-2 text-sm text-[var(--p-muted)] ${text ? 'mt-3' : ''}`}>
          {details.map((d) => (
            <li key={d.key} className="flex items-center gap-2">
              <Icon name={d.icon!} size={15} className="shrink-0 text-[var(--p-faint)]" />
              <span>{d.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SectionBlock({
  section,
  t,
  guard,
  onOpenImage,
}: {
  section: ProfileSection;
  t: ProfileStrings;
  guard: (e: React.MouseEvent) => void;
  onOpenImage: (images: string[], index: number) => void;
}) {
  const title = pick(section.content, 'title') || undefined;

  if (section.type === 'VIDEO') {
    const src = embedUrl(pick(section.content, 'videoUrl'));
    if (!src) return null;
    return (
      <Block title={title} edit="sections">
        <div className="aspect-video overflow-hidden rounded-[calc(18px*var(--p-r,1))] bg-black ring-1 ring-inset ring-[var(--p-line)]">
          <iframe src={src} title={title ?? 'Video'} className="h-full w-full" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
      </Block>
    );
  }

  if (section.type === 'PORTFOLIO') {
    const images = Array.isArray(section.content.images) ? (section.content.images as unknown[]).filter((x): x is string => typeof x === 'string' && !!x) : [];
    if (!images.length) return null;
    return (
      <Block title={title} edit="sections">
        <div className={`grid gap-2.5 ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {images.map((src, i) => (
            <button
              key={`${src}-${i}`}
              onClick={() => onOpenImage(images, i)}
              className={`overflow-hidden rounded-[calc(18px*var(--p-r,1))] bg-[var(--p-elevated)] ${images.length === 1 ? 'aspect-[4/3]' : 'aspect-square'} ${images.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : ''}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />
            </button>
          ))}
        </div>
      </Block>
    );
  }

  if (section.type === 'CREDENTIALS') {
    const items = (Array.isArray(section.content.items) ? section.content.items : []).filter(
      (x): x is { name: string; issuer?: string; year?: string } => !!x && typeof x === 'object' && typeof (x as { name?: unknown }).name === 'string' && !!(x as { name: string }).name.trim(),
    );
    if (!items.length) return null;
    return (
      <Block title={title ?? t.credentials} edit="sections">
        <List>
          {items.map((c, i) => (
            <li key={`${c.name}-${i}`} className="flex min-h-[60px] items-center gap-3 px-3.5 py-2.5">
              <Tile>
                <Icon name="award" size={18} className="text-[var(--p-accent)]" />
              </Tile>
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block text-md font-medium leading-snug">{c.name}</span>
                {(c.issuer || c.year) && (
                  <span dir="auto" className="block text-sm text-[var(--p-faint)]">
                    {[c.issuer, c.year].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
            </li>
          ))}
        </List>
      </Block>
    );
  }

  if (section.type === 'CLIENTS') {
    const logos = Array.isArray(section.content.logos) ? (section.content.logos as unknown[]).filter((x): x is string => typeof x === 'string' && !!x) : [];
    if (!logos.length) return null;
    return (
      <Block title={title ?? t.clients} edit="sections">
        <ul className="grid grid-cols-3 gap-2">
          {logos.map((src, i) => (
            <li key={`${src}-${i}`} className="flex aspect-[3/2] items-center justify-center rounded-[calc(12px*var(--p-r,1))] bg-white p-3 ring-1 ring-inset ring-black/[0.06]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
            </li>
          ))}
        </ul>
      </Block>
    );
  }

  if (section.type === 'BOOKING') {
    const url = pick(section.content, 'bookingUrl');
    if (!url) return null;
    const href = externalUrl(url);
    return (
      <Block title={title} edit="sections">
        <List>
          <Row
            href={href}
            onClick={(e) => {
              guard(e);
              // A Zoom, Teams or Meet link opens its app on a phone.
              if (!e.defaultPrevented) openInItsApp(e, href);
            }}
            icon={
              <Tile>
                <Icon name="calendar" size={18} className="text-[var(--p-accent)]" />
              </Tile>
            }
            label={pick(section.content, 'buttonLabel') || t.labels['Book a meeting']}
            sub={href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
          />
        </List>
      </Block>
    );
  }

  const text = pick(section.content, 'body');
  if (!text) return null;
  return (
    <Block title={title} edit="sections">
      <div>
        {pick(section.content, 'subtitle') && <p className="mb-1.5 text-md font-medium">{pick(section.content, 'subtitle')}</p>}
        <p dir="auto" className="whitespace-pre-line text-lg leading-[1.7] text-[var(--p-muted)]">{text}</p>
      </div>
    </Block>
  );
}

/* ---------------------------------------------------------------------------
 * Sheets
 * ------------------------------------------------------------------------- */

function BottomSheet({
  open,
  onClose,
  contained,
  title,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Inside the Studio frame rather than the window. */
  contained: boolean;
  title: string;
  closeLabel: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    // The page behind should not scroll while the sheet is up.
    const prev = document.body.style.overflow;
    if (!contained) document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, contained]);

  // Kept on screen while it slides away, then removed (see .p-sheet in globals.css).
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) {
      setShown(true);
      return;
    }
    const timer = setTimeout(() => setShown(false), SHEET_OUT_MS);
    return () => clearTimeout(timer);
  }, [open]);
  if (!shown) return null;

  const pos = contained ? 'absolute' : 'fixed';
  const closing = open ? undefined : '';
  return (
    <>
      <div onClick={onClose} data-closing={closing} className={`p-scrim ${pos} inset-0 z-40 bg-black/40`} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-closing={closing}
        className={`p-sheet ${pos} inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88%] w-full max-w-[440px] flex-col rounded-t-[20px] bg-[var(--p-surface)] text-[var(--p-fg)] shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.35)] ${
          contained ? '' : 'max-h-[88dvh] pb-[env(safe-area-inset-bottom)]'
        }`}
      >
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-[var(--p-line-strong)]" aria-hidden />
        <div className="flex items-start gap-3 px-5 pb-2 pt-3">
          <h2 className="min-w-0 flex-1 text-lg font-semibold leading-snug">{title}</h2>
          <button onClick={onClose} aria-label={closeLabel} className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--p-muted)] active:bg-[var(--p-elevated)]">
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
      </div>
    </>
  );
}

/** How long a sheet takes to slide away; matches p-sheet-out. */
const SHEET_OUT_MS = 200;

function ShareBody({ slug, name, t, preview }: { slug: string; name: string; t: ProfileStrings; preview: boolean }) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // The clean card address: without the chip or passcode it arrived with.
    const u = new URL(window.location.href);
    setUrl(preview ? `${u.origin}/c/${slug}` : `${u.origin}${u.pathname}${u.searchParams.get('p') ? `?p=${encodeURIComponent(u.searchParams.get('p')!)}` : ''}`);
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, [slug, preview]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      if (!preview) track(slug, 'SHARE', { via: 'copy' });
    } catch {
      // clipboard blocked; the link is on screen to copy by hand
    }
  }
  async function share() {
    try {
      await navigator.share({ title: name, url });
      if (!preview) track(slug, 'SHARE', { via: 'native' });
    } catch {
      // cancelled
    }
  }

  return (
    <div className="text-center">
      <p className="text-base text-[var(--p-muted)]">{t.shareHint}</p>
      <div className="mx-auto mt-4 w-fit rounded-[16px] bg-white p-3 ring-1 ring-inset ring-black/5">
        <QRCode value={url || `/c/${slug}`} size={196} />
      </div>
      <p dir="ltr" className="mx-auto mt-3 max-w-full truncate font-mono text-xs text-[var(--p-faint)]">
        {url.replace(/^https?:\/\//, '')}
      </p>
      <div className={`mt-5 grid gap-2 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button onClick={copy} className="flex h-12 items-center justify-center gap-2 rounded-[12px] text-md font-medium ring-1 ring-inset ring-[var(--p-line-strong)] active:bg-[var(--p-elevated)]">
          <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? t.linkCopied : t.copyLink}
        </button>
        {canShare && (
          <button onClick={share} className="flex h-12 items-center justify-center gap-2 rounded-[12px] bg-[var(--p-accent)] text-md font-medium text-[var(--p-on-accent)] active:opacity-85">
            <Icon name="share" size={16} /> {t.shareVia}
          </button>
        )}
      </div>
    </div>
  );
}

type Intent = 'CONTACT' | 'MEETING' | 'QUOTE';

/** The open meeting times the server offers, in the owner's time zone. */
type Availability = { enabled: boolean; timezone: string; length: number; days: { date: string; slots: { time: string; at: string }[] }[] };

/** "Africa/Cairo" at an instant → "Cairo (GMT+3)". */
function zoneLabel(tz: string, at: Date): string {
  const city = tz.split('/').pop()!.replace(/_/g, ' ');
  const offset = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? '';
  return offset ? `${city} (${offset})` : city;
}

/**
 * A visitor at a fair often has no signal. What they send then is kept on
 * their phone and sent once it is back (on the next card page, or the moment
 * the connection returns). The API takes the same details twice as one lead,
 * so a send that did arrive the first time is not doubled. A meeting time
 * someone else took meanwhile goes as a contact request naming that time, so
 * the details still reach the owner.
 */
const KEPT = 'vx_card_outbox';

function keepForLater(body: string) {
  try {
    const list = JSON.parse(localStorage.getItem(KEPT) || '[]') as string[];
    localStorage.setItem(KEPT, JSON.stringify([...list, body]));
  } catch {
    /* no storage: nothing can be kept */
  }
}

let sendingKept = false;
let retryKept: ReturnType<typeof setTimeout> | undefined;
/** Tries again in a while: the API asked to slow down, was not there, or the signal goes nowhere. */
function sendKeptIn(seconds: number) {
  clearTimeout(retryKept);
  retryKept = setTimeout(() => void sendKept(), Math.min(Math.max(seconds, 15), 3600) * 1000);
}

async function sendKept() {
  if (sendingKept || typeof navigator === 'undefined' || navigator.onLine === false) return;
  let list: string[];
  try {
    list = JSON.parse(localStorage.getItem(KEPT) || '[]') as string[];
  } catch {
    return;
  }
  if (!list.length) return;
  sendingKept = true;
  const post = (body: string) => fetch(`${API_URL}/leads/capture`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  try {
    while (list.length) {
      let res = await post(list[0]);
      if (res.status === 409) {
        const d = JSON.parse(list[0]) as { meetingAt?: string; note?: string };
        const asked = d.meetingAt ? `Asked for a meeting at ${d.meetingAt}.` : '';
        res = await post(JSON.stringify({ ...d, intent: 'CONTACT', meetingAt: undefined, note: [d.note, asked].filter(Boolean).join(' ') }));
      }
      // Try again later when the API is busy or limiting; anything else is settled.
      if (res.status === 429) {
        const wait = ((await res.json().catch(() => null)) as { retryAfter?: number } | null)?.retryAfter;
        sendKeptIn(typeof wait === 'number' ? wait : 60);
        break;
      }
      if (res.status >= 500) {
        sendKeptIn(60);
        break;
      }
      list = list.slice(1);
      localStorage.setItem(KEPT, JSON.stringify(list));
    }
  } catch {
    // Still no connection: kept for when the phone says it is back, and tried
    // now and then too, since a phone can say "online" on a signal that goes nowhere.
    sendKeptIn(30);
  } finally {
    if (!list.length) localStorage.removeItem(KEPT);
    sendingKept = false;
  }
}

/**
 * Keeps this card on the phone (sw.js): the page, what it loaded and its
 * contact file, so it opens again without a signal. The first visit arrives
 * before the service worker runs, so the page hands over the list itself.
 * Returns whether the phone is offline now, for the note at the top.
 */
function useKeepForOffline(enabled: boolean): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const update = () => setOffline(navigator.onLine === false);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    const contact = document.querySelector<HTMLAnchorElement>('a[href*="/contact.vcf"]')?.href;
    keepThisPage(contact ? [contact] : []);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [enabled]);
  return offline;
}

/** Sends whatever this phone kept from an earlier card visit, now and when the connection returns. */
function useSendKept(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    void sendKept();
    const onOnline = () => void sendKept();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [enabled]);
}

/** The line under a card-form field that says what is wrong, in the card's own colours. */
function FormProblem({ id, text }: { id: string; text: string }) {
  if (!text) return null;
  return (
    <p id={id} className="-mt-1 px-1 text-sm text-[#d4453a]">
      {text}
    </p>
  );
}

function ExchangeBody({ profile, t, preview, tagUid, vcardUrl }: { profile: ProfileData; t: ProfileStrings; preview: boolean; tagUid?: string; vcardUrl: string }) {
  const [intent, setIntent] = useState<Intent>('CONTACT');
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', note: '', website: '' });
  const [date, setDate] = useState('');
  // The chosen slot's instant.
  const [slot, setSlot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Intent | null>(null);
  // Sent while there was no signal: kept on this phone until it goes out.
  const [kept, setKept] = useState(false);
  // null while loading; a failed load reads as "no times".
  const [times, setTimes] = useState<Availability | null>(null);
  const [visitorZone, setVisitorZone] = useState('');
  const locale = profile.lang === 'ar' ? 'ar-EG' : 'en-GB';

  const loadTimes = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/c/${profile.slug}/availability`);
      if (!res.ok) throw new Error();
      const a = (await res.json()) as Availability;
      setTimes(a);
      setDate((d) => (a.days.some((x) => x.date === d) ? d : a.days[0]?.date ?? ''));
    } catch {
      setTimes({ enabled: true, timezone: 'UTC', length: 30, days: [] });
    }
  }, [profile.slug]);

  useEffect(() => {
    void loadTimes();
    setVisitorZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [loadTimes]);
  const intents = (['CONTACT', 'MEETING', 'QUOTE'] as const).filter((i) => i !== 'MEETING' || times?.enabled !== false);
  const day = times?.days.find((d) => d.date === date);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Checked as the visitor types, under each field, in the card's language.
  const digits = form.phone.replace(/\D/g, '').length;
  const checks = useChecks({
    name: form.name.trim() ? null : 'required',
    email: form.email.trim() && !isEmail(form.email) ? 'email' : null,
    phone: form.phone.trim() && (digits < 7 || !/^[+\d\s().-]+$/.test(form.phone.trim())) ? 'phone' : null,
    contact: !form.email.trim() && !form.phone.trim() ? 'oneOf' : null,
    note: intent === 'QUOTE' && !form.note.trim() ? 'required' : null,
  });
  const words = { name: t.nameNeeded, email: t.emailWrong, phone: t.phoneWrong, contact: t.needContact, note: t.noteNeeded };
  const problem = (k: keyof typeof words) => (checks.shown(k) ? words[k] : '');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!checks.check()) return;
    if (preview) {
      setDone(intent);
      return;
    }
    setBusy(true);
    const body = JSON.stringify({
      slug: profile.slug,
      intent,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || undefined,
      company: form.company.trim() || undefined,
      note: form.note.trim() || undefined,
      meetingAt: intent === 'MEETING' && slot ? slot : undefined,
      visitorId: visitorId(),
      // The chip this visitor tapped, so the lead is credited to it.
      tagUid,
      // The hidden field: empty from a person, filled by a bot.
      website: form.website || undefined,
    });
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new TypeError('offline');
      const res = await fetch(`${API_URL}/leads/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.status === 429) throw new Error(t.tooMany);
      if (res.status === 409) {
        // Someone else took the time a moment ago: show what is left.
        setSlot('');
        void loadTimes();
        throw new Error(t.slotTaken);
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const message = (Array.isArray(data?.errors) && data.errors[0]?.message) || data?.message;
        if (!message) throw new Error(t.failed);
        // Loaded only when a send is refused, so the card itself stays light.
        const { apiErrorText } = await import('@/lib/apiErrors');
        throw new Error(apiErrorText(message, [], profile.lang === 'ar' ? 'ar' : 'en'));
      }
      setDone(intent);
    } catch (err) {
      // No signal (common at a fair): keep the details on this phone and send them once it is back.
      if (err instanceof TypeError) {
        keepForLater(body);
        setKept(true);
        setDone(intent);
      } else setError(err instanceof TypeError ? t.failed : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="py-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--p-accent)] text-[var(--p-on-accent)]">
          <Icon name="check" size={22} />
        </span>
        <p className="mt-4 text-lg font-semibold">{kept ? t.keptTitle : t.done[done]}</p>
        <p className="mt-1 text-base text-[var(--p-muted)]">{fill(kept ? t.keptOffline : t.doneHint, { name: profile.name })}</p>
        {/* The exchange goes both ways: now keep their number too. */}
        <a
          href={vcardUrl}
          onClick={(e) => {
            if (preview) e.preventDefault();
            else track(profile.slug, 'SAVE');
          }}
          className="mx-auto mt-6 flex h-12 max-w-[320px] items-center justify-center gap-2 rounded-[12px] bg-[var(--p-elevated)] px-4 text-md font-medium text-[var(--p-fg)] ring-1 ring-inset ring-[var(--p-line)] transition-opacity active:opacity-85"
        >
          <Icon name="user-plus" size={17} />
          <span className="truncate">{fill(t.saveBack, { name: profile.name })}</span>
        </a>
        {preview && <p className="mt-3 text-xs text-[var(--p-faint)]">{t.previewOnly}</p>}
      </div>
    );
  }

  const field = 'h-12 w-full rounded-[12px] bg-[var(--p-elevated)] px-3.5 text-lg text-[var(--p-fg)] outline-none ring-1 ring-inset ring-transparent placeholder:text-[var(--p-faint)] focus:ring-[var(--p-accent)] aria-[invalid=true]:ring-[#d4453a]';

  return (
    <form onSubmit={submit} noValidate className="space-y-2.5">
      <p className="text-base text-[var(--p-muted)]">{t.exchangeHint}</p>
      <div role="radiogroup" className="flex rounded-[12px] bg-[var(--p-elevated)] p-1">
        {intents.map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={intent === i}
            onClick={() => {
              setIntent(i);
              setError('');
            }}
            className={`h-10 flex-1 rounded-[9px] text-base font-medium transition-colors ${intent === i ? 'bg-[var(--p-surface)] text-[var(--p-fg)] shadow-sm' : 'text-[var(--p-muted)]'}`}
          >
            {t.intents[i]}
          </button>
        ))}
      </div>

      {/* A trap for bots: out of sight and out of the tab order, so a person never fills it. */}
      <div aria-hidden className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} name="website" />
        </label>
      </div>
      <input className={field} placeholder={t.fullName} value={form.name} onChange={set('name')} autoComplete="name" aria-label={t.fullName} {...checks.bind('name', 'xf-name')} />
      <FormProblem id="xf-name" text={problem('name')} />
      <input className={field} type="email" dir="ltr" placeholder={t.email} value={form.email} onChange={set('email')} autoComplete="email" aria-label={t.email} style={{ textAlign: profile.lang === 'ar' ? 'right' : 'left' }} {...checks.bind('email', 'xf-email')} />
      <FormProblem id="xf-email" text={problem('email')} />
      <input className={field} type="tel" dir="ltr" placeholder={t.phone} value={form.phone} onChange={set('phone')} autoComplete="tel" aria-label={t.phone} style={{ textAlign: profile.lang === 'ar' ? 'right' : 'left' }} {...checks.bind('phone', 'xf-phone')} />
      <FormProblem id="xf-phone" text={problem('phone') || problem('contact')} />
      <input className={field} placeholder={`${t.company} (${t.optional})`} value={form.company} onChange={set('company')} autoComplete="organization" aria-label={t.company} />

      {intent === 'MEETING' && (
        <div className="space-y-2.5 pt-1">
          {!times ? (
            <p className="flex h-24 items-center justify-center gap-2 text-sm text-[var(--p-muted)]">
              <Icon name="loader" size={15} className="animate-spin" /> {t.loadingTimes}
            </p>
          ) : times.days.length === 0 ? (
            <p className="rounded-[12px] bg-[var(--p-elevated)] px-3.5 py-3 text-sm leading-snug text-[var(--p-muted)]">{fill(t.noTimes, { name: profile.name })}</p>
          ) : (
            <>
              <div>
                <span className="mb-1.5 block text-sm text-[var(--p-muted)]">{t.pickDay}</span>
                {/* Two weeks of working days, scrolled sideways. */}
                <div role="radiogroup" aria-label={t.pickDay} className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-0.5">
                  {times.days.map((d) => {
                    const at = new Date(`${d.date}T12:00:00Z`);
                    const on = d.date === date;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => {
                          setDate(d.date);
                          setSlot('');
                        }}
                        className={`flex h-[58px] w-[52px] shrink-0 flex-col items-center justify-center rounded-[12px] ${on ? 'bg-[var(--p-accent)] text-[var(--p-on-accent)]' : 'bg-[var(--p-elevated)] text-[var(--p-fg)]'}`}
                      >
                        <span className={`text-2xs ${on ? '' : 'text-[var(--p-muted)]'}`}>{new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(at)}</span>
                        <span className="text-lg font-semibold tabular-nums">{new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' }).format(at)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {day && (
                <div>
                  <span className="mb-1.5 block text-sm text-[var(--p-muted)]">
                    {new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day.date}T12:00:00Z`))}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {day.slots.map((s) => (
                      <button
                        key={s.at}
                        type="button"
                        onClick={() => setSlot(s.at)}
                        aria-pressed={slot === s.at}
                        className={`h-11 rounded-[10px] text-base tabular-nums ${slot === s.at ? 'bg-[var(--p-accent)] text-[var(--p-on-accent)]' : 'bg-[var(--p-elevated)] text-[var(--p-fg)]'}`}
                      >
                        {new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: times.timezone }).format(new Date(s.at))}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-xs leading-snug text-[var(--p-faint)]">
                {fill(t.timesIn, { zone: zoneLabel(times.timezone, new Date(slot || Date.now())), length: String(times.length) })}
                {/* A visitor elsewhere sees the time on their own clock too. */}
                {slot && visitorZone && visitorZone !== times.timezone && (
                  <>
                    {' '}
                    {fill(t.yourTime, {
                      time: new Intl.DateTimeFormat(locale, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: visitorZone }).format(new Date(slot)),
                    })}
                  </>
                )}
              </p>
            </>
          )}
        </div>
      )}

      {intent !== 'CONTACT' && (
        <textarea
          rows={3}
          className={`${field} h-auto resize-none py-3`}
          placeholder={intent === 'QUOTE' ? t.quoteNote : `${t.note} (${t.optional})`}
          value={form.note}
          onChange={set('note')}
          aria-label={t.note}
          {...checks.bind('note', 'xf-note')}
        />
      )}
      {intent !== 'CONTACT' && (
        <FormProblem id="xf-note" text={problem('note')} />
      )}

      {error && <p role="alert" className="text-sm text-[#d4453a]">{error}</p>}

      <p className="flex items-start gap-2 pt-1 text-xs leading-snug text-[var(--p-faint)]">
        <Icon name="lock" size={13} className="mt-0.5 shrink-0" />
        <span>
          {fill(t.privacy, { name: profile.name })}
          {/* The workspace's own policy when it has one, the platform's otherwise. */}{' '}
          <a href={profile.privacyUrl || '/legal/privacy'} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2" onClick={(e) => preview && e.preventDefault()}>
            {t.privacyLink}
          </a>
        </span>
      </p>

      <button type="submit" disabled={busy || (intent === 'MEETING' && !slot)} className="mt-1 flex h-12 w-full items-center justify-center rounded-[12px] bg-[var(--p-accent)] text-md font-medium text-[var(--p-on-accent)] disabled:opacity-50">
        {busy ? t.sending : t.send[intent]}
      </button>
    </form>
  );
}

