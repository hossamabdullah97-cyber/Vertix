'use client';

import { useEffect, useState } from 'react';
import { LineIcon as Icon } from '@/components/LineIcon';
import { initials, embedOf, pick, type ProfileData, type ProfileSection } from '@/lib/profile';
import type { ProfileStrings } from '@/lib/profileI18n';
import { spacedPhone } from '@/lib/phone-display';
import { amountOf, currencySign, daysOf, imagesOf, isOver, isWorkKind, openAt, safeHref, sayTime, shownItems, textOf, WEEK, workName, type Item, type WorkKind } from '@/lib/work';

/**
 * A card's sections under its apps: what a business shows of its work. Each
 * is drawn from what it holds, and one with nothing in it is not drawn.
 */

type Open = (e: React.MouseEvent, href: string, kind: WorkKind) => void;
interface Props {
  profile: ProfileData;
  section: ProfileSection;
  t: ProfileStrings;
  /** A link of the section tapped: counted, and opened in its app where it has one. */
  onOpen: Open;
  onImage: (images: string[], index: number) => void;
}

/** These had no heading of their own before trades named them, so cards made then stay as they are. */
const QUIET: WorkKind[] = ['PORTFOLIO', 'VIDEO', 'BOOKING', 'SOCIAL'];

export function WorkSection(props: Props) {
  const { profile, section } = props;
  if (!isWorkKind(section.type) || !amountOf(section.type, section.content)) return null;
  const kind = section.type;
  const { trade, look, lang } = profile;
  const title = pick(section.content, 'title') || (kind !== 'SOCIAL' && (trade || !QUIET.includes(kind)) ? workName(kind, trade, lang) : '');
  const boxed = look.frame === 'boxed';
  const body = <Body {...props} kind={kind} />;
  return (
    <section className={boxed ? 'mt-3.5 overflow-hidden rounded-[calc(22px*var(--p-r,1))] bg-[var(--p-panel)] p-4' : 'mt-7'} data-edit={`section:${section.id}`} data-kind={kind}>
      {title && <h2 className="mb-3 text-xl font-semibold">{title}</h2>}
      {/* In a box of its own, what stood on grey stands on the card's own background. */}
      <div style={boxed ? ({ '--p-panel': 'var(--p-surface)' } as React.CSSProperties) : undefined}>{body}</div>
    </section>
  );
}

const PANEL = 'rounded-[calc(18px*var(--p-r,1))] bg-[var(--p-panel)]';
/** A row that is swiped, out to the card's edges. */
const STRIP = 'no-scrollbar -mx-[18px] flex gap-3 overflow-x-auto px-[18px]';

function Body(p: Props & { kind: WorkKind }) {
  const { kind, section, profile, t, onOpen, onImage } = p;
  const { content } = section;
  const items = shownItems(kind, content);
  switch (kind) {
    case 'PORTFOLIO':
      return <Gallery images={imagesOf(kind, content)} style={profile.look.gallery} onImage={onImage} />;
    case 'PROJECTS':
      return <Projects items={items} t={t} onOpen={onOpen} onImage={onImage} />;
    case 'VIDEO':
      return <Videos items={items} t={t} onOpen={onOpen} />;
    case 'MENU':
      return <Menu items={items} style={profile.look.menu} sign={currencySign(content.currency, profile.lang)} onImage={onImage} />;
    case 'OFFERS':
      return <Offers items={items} lang={profile.lang} t={t} />;
    case 'HOURS':
      return <Hours content={content} lang={profile.lang} t={t} />;
    case 'BEFORE_AFTER':
      return (
        <div className="space-y-4">
          {items.map((x, i) => (
            <Compare key={i} item={x} t={t} />
          ))}
        </div>
      );
    case 'FILE':
      return (
        <Rows>
          {items.map((x, i) => (
            <LinkRow key={i} icon="file-text" label={textOf(x.name) || workName('FILE', profile.trade, profile.lang)} sub="PDF" href={safeHref(x.url)!} onOpen={(e, href) => onOpen(e, href, kind)} />
          ))}
        </Rows>
      );
    case 'BOOKING':
      return (
        <Rows>
          {items.map((x, i) => {
            const href = safeHref(x.url)!;
            return <LinkRow key={i} icon="calendar" label={textOf(x.label) || t.labels['Book a meeting']!} sub={href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} ltr href={href} onOpen={(e, to) => onOpen(e, to, kind)} />;
          })}
        </Rows>
      );
    case 'BRANCHES':
      return (
        <ul className="space-y-2">
          {items.map((x, i) => (
            <Branch key={i} item={x} t={t} onOpen={onOpen} />
          ))}
        </ul>
      );
    case 'REVIEWS':
      return (
        <ul className={items.length > 1 ? STRIP : ''}>
          {items.map((x, i) => (
            <li key={i} className={`${PANEL} p-[18px] ${items.length > 1 ? 'w-[270px] shrink-0' : ''}`}>
              <p dir="auto" className="whitespace-pre-line text-md leading-relaxed">
                {textOf(x.text)}
              </p>
              {textOf(x.name) && (
                <p dir="auto" className="mt-2.5 text-sm font-medium text-[var(--p-muted)]">
                  {textOf(x.name)}
                </p>
              )}
            </li>
          ))}
        </ul>
      );
    case 'TEAM':
      return (
        <ul className="grid grid-cols-3 gap-x-2 gap-y-5 text-center">
          {items.map((x, i) => (
            <li key={i} className="min-w-0">
              <span className="mx-auto flex h-[84px] w-[84px] items-center justify-center overflow-hidden rounded-[calc(26px*var(--p-r,1))] bg-[var(--p-panel)] text-2xl font-semibold">
                {textOf(x.image) ? <Picture src={textOf(x.image)} /> : initials(textOf(x.name))}
              </span>
              <p dir="auto" className="mt-2 break-words text-base font-semibold leading-snug">{textOf(x.name)}</p>
              {textOf(x.role) && <p dir="auto" className="break-words text-sm leading-snug text-[var(--p-muted)]">{textOf(x.role)}</p>}
            </li>
          ))}
        </ul>
      );
    case 'CLIENTS':
      return (
        <ul className="grid grid-cols-3 gap-2">
          {imagesOf(kind, content).map((src, i) => (
            <li key={`${src}-${i}`} className="flex aspect-[3/2] items-center justify-center rounded-[calc(12px*var(--p-r,1))] bg-white p-3 ring-1 ring-inset ring-black/[0.06]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
            </li>
          ))}
        </ul>
      );
    case 'CREDENTIALS':
      return (
        <Rows>
          {items.map((c, i) => (
            <li key={i} className="flex min-h-[60px] items-center gap-3 px-3.5 py-2.5">
              <Tile icon="award" />
              <span className="min-w-0 flex-1">
                <span dir="auto" className="block text-md font-medium leading-snug">{textOf(c.name)}</span>
                {(textOf(c.issuer) || textOf(c.year)) && (
                  <span dir="auto" className="block text-sm text-[var(--p-faint)]">
                    {[textOf(c.issuer), textOf(c.year)].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
            </li>
          ))}
        </Rows>
      );
    case 'FAQ':
      return (
        <div className="space-y-2">
          {items.map((x, i) => (
            <details key={i} className={`group ${PANEL} [&_summary::-webkit-details-marker]:hidden`}>
              <summary dir="auto" className="flex min-h-[54px] cursor-pointer list-none items-center gap-3 px-4 py-3 text-md font-medium">
                <span className="min-w-0 flex-1">{textOf(x.question)}</span>
                <Icon name="chevron-down" size={17} className="shrink-0 text-[var(--p-faint)] transition-transform group-open:rotate-180" />
              </summary>
              {textOf(x.answer) && (
                <p dir="auto" className="whitespace-pre-line px-4 pb-4 text-md leading-relaxed text-[var(--p-muted)]">
                  {textOf(x.answer)}
                </p>
              )}
            </details>
          ))}
        </div>
      );
    case 'SOCIAL':
      return (
        <div>
          {pick(content, 'subtitle') && <p className="mb-1.5 text-md font-medium">{pick(content, 'subtitle')}</p>}
          <p dir="auto" className="whitespace-pre-line text-lg leading-[1.7] text-[var(--p-muted)]">
            {pick(content, 'body')}
          </p>
        </div>
      );
  }
}

function Picture({ src, className = '' }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" draggable={false} className={`h-full w-full object-cover ${className}`} />;
}
const Rows = ({ children }: { children: React.ReactNode }) => <ul className="overflow-hidden rounded-[calc(20px*var(--p-r,1))] bg-[var(--p-panel)] py-1">{children}</ul>;
const Tile = ({ icon }: { icon: string }) => (
  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[calc(11px*var(--p-r,1))] bg-[var(--p-line)]">
    <Icon name={icon} size={18} />
  </span>
);

function LinkRow({ icon, label, sub, ltr, href, onOpen }: { icon: string; label: string; sub?: string; ltr?: boolean; href: string; onOpen: (e: React.MouseEvent, href: string) => void }) {
  return (
    <li>
      <a href={href} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noreferrer" onClick={(e) => onOpen(e, href)} className="flex min-h-[62px] items-center gap-3 px-3.5 py-1.5">
        <Tile icon={icon} />
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-md font-semibold">{label}</span>
          {sub && (
            <span dir={ltr ? 'ltr' : undefined} className={`block truncate text-sm text-[var(--p-faint)] ${ltr ? 'text-start card-rtl:text-right' : ''}`}>
              {sub}
            </span>
          )}
        </span>
        <Icon name="chevron-down" size={18} className="shrink-0 -rotate-90 text-[var(--p-faint)] card-rtl:rotate-90" />
      </a>
    </li>
  );
}

function Gallery({ images, style, onImage }: { images: string[]; style: ProfileData['look']['gallery']; onImage: Props['onImage'] }) {
  const tile = (src: string, i: number, className: string) => (
    <button key={`${src}-${i}`} type="button" onClick={() => onImage(images, i)} className={`overflow-hidden rounded-[calc(18px*var(--p-r,1))] bg-[var(--p-elevated)] ${className}`}>
      <Picture src={src} />
    </button>
  );
  if (images.length === 1) return <div className="grid">{tile(images[0]!, 0, 'aspect-[4/3]')}</div>;
  if (style === 'strip') return <div className={STRIP}>{images.map((src, i) => tile(src, i, 'h-[250px] w-[220px] shrink-0'))}</div>;
  if (style === 'hero') return <div className="grid grid-cols-4 gap-2">{images.map((src, i) => tile(src, i, i === 0 ? 'col-span-4 aspect-[3/2]' : 'aspect-square'))}</div>;
  return <div className="grid grid-cols-2 gap-2.5">{images.map((src, i) => tile(src, i, images.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square'))}</div>;
}

function Projects({ items, t, onOpen, onImage }: { items: Item[]; t: ProfileStrings; onOpen: Open; onImage: Props['onImage'] }) {
  const images = items.map((x) => textOf(x.image)).filter(Boolean);
  return (
    <ul className={items.length > 1 ? STRIP : ''}>
      {items.map((x, i) => {
        const [image, href] = [textOf(x.image), safeHref(x.url)];
        return (
          <li key={i} className={`flex flex-col rounded-[calc(22px*var(--p-r,1))] bg-[var(--p-panel)] p-2.5 ${items.length > 1 ? 'w-[270px] shrink-0' : ''}`}>
            {image && (
              <button type="button" onClick={() => onImage(images, images.indexOf(image))} className="aspect-[3/2] overflow-hidden rounded-[calc(16px*var(--p-r,1))] bg-[var(--p-elevated)]">
                <Picture src={image} />
              </button>
            )}
            <div className="px-2 pb-1.5 pt-3">
              <p dir="auto" className="text-md font-semibold leading-snug">{textOf(x.name)}</p>
              {textOf(x.text) && (
                <p dir="auto" className="mt-1 whitespace-pre-line text-base leading-snug text-[var(--p-muted)]">
                  {textOf(x.text)}
                </p>
              )}
              {href && (
                <a href={href} target="_blank" rel="noreferrer" onClick={(e) => onOpen(e, href, 'PROJECTS')} className="mt-1 inline-flex min-h-[44px] items-center text-base font-semibold underline decoration-[var(--p-line-strong)] underline-offset-4">
                  {t.seeMore}
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Videos({ items, t, onOpen }: { items: Item[]; t: ProfileStrings; onOpen: Open }) {
  const one = items.length === 1;
  const plays = items.map((x) => ({ x, href: safeHref(x.url)!, play: embedOf(textOf(x.url)) }));
  return (
    <div className={one ? '' : STRIP}>
      {plays.map(({ x, href, play }, i) => (
        <div key={i} className={one ? '' : play?.tall ? 'w-[200px] shrink-0' : 'w-[290px] shrink-0'}>
          {play ? (
            <div className={`overflow-hidden rounded-[calc(18px*var(--p-r,1))] bg-black ${play.tall ? `aspect-[9/16] ${one ? 'mx-auto max-w-[270px]' : ''}` : 'aspect-video'}`}>
              <iframe src={play.src} title={textOf(x.name) || 'Video'} className="h-full w-full" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            </div>
          ) : (
            // A site whose player cannot stand on another page: a way to it instead.
            <Rows>
              <LinkRow icon="youtube" label={textOf(x.name) || t.watch} sub={href.replace(/^https?:\/\/(www\.)?/, '')} ltr href={href} onOpen={(e, to) => onOpen(e, to, 'VIDEO')} />
            </Rows>
          )}
          {play && textOf(x.name) && (
            <p dir="auto" className="mt-2 text-base font-medium leading-snug">
              {textOf(x.name)}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function Menu({ items, style, sign, onImage }: { items: Item[]; style: ProfileData['look']['menu']; sign: string; onImage: Props['onImage'] }) {
  const groups = [...new Set(items.map((x) => textOf(x.group)))];
  const images = items.map((x) => textOf(x.image)).filter(Boolean);
  const price = (x: Item) =>
    textOf(x.price) && (
      <span className="shrink-0 whitespace-nowrap text-md font-semibold">
        <bdi>{textOf(x.price)}</bdi> <span className="text-sm font-medium text-[var(--p-muted)]">{sign}</span>
      </span>
    );
  const words = (x: Item) => (
    <>
      <span dir="auto" className="block text-md font-medium leading-snug">{textOf(x.name)}</span>
      {textOf(x.text) && <span dir="auto" className="mt-0.5 block text-sm leading-snug text-[var(--p-muted)]">{textOf(x.text)}</span>}
    </>
  );
  const picture = (x: Item, className: string) => (
    <button type="button" onClick={() => onImage(images, images.indexOf(textOf(x.image)))} aria-label={textOf(x.name)} className={`shrink-0 overflow-hidden bg-[var(--p-elevated)] ${className}`}>
      <Picture src={textOf(x.image)} />
    </button>
  );
  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const own = items.filter((x) => textOf(x.group) === g);
        return (
          <div key={g}>
            {g && (
              <h3 dir="auto" className="mb-1.5 text-md font-semibold text-[var(--p-muted)]">
                {g}
              </h3>
            )}
            {style === 'cards' ? (
              <ul className={STRIP}>
                {own.map((x, i) => (
                  <li key={i} className="flex w-[168px] shrink-0 flex-col rounded-[calc(20px*var(--p-r,1))] bg-[var(--p-panel)] p-2">
                    {textOf(x.image) && picture(x, 'aspect-square w-full rounded-[calc(15px*var(--p-r,1))]')}
                    <span className="flex-1 px-1.5 pt-2.5">{words(x)}</span>
                    <span className="px-1.5 pb-1.5 pt-2">{price(x)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul>
                {own.map((x, i) => (
                  <li key={i} className="flex min-h-[54px] items-center gap-3.5 border-b border-[var(--p-line)] py-2.5 last:border-b-0">
                    {style === 'photos' && textOf(x.image) && picture(x, 'h-[68px] w-[68px] rounded-[calc(16px*var(--p-r,1))]')}
                    <span className="min-w-0 flex-1">{words(x)}</span>
                    {price(x)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The visitor's own moment, known once the page is on their screen; until then nothing is said that depends on it. */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Offers({ items, lang, t }: { items: Item[]; lang: 'en' | 'ar'; t: ProfileStrings }) {
  const now = useNow();
  // One that ended is not shown; the server, not knowing the visitor's day, leaves out only what is long over.
  const on = items.filter((x) => !isOver(x.until, now ?? new Date(Date.now() - 864e5)));
  if (!on.length) return <p className="text-md text-[var(--p-muted)]">{t.noOffers}</p>;
  return (
    <ul className="space-y-2.5">
      {on.map((x, i) => (
        <li key={i} className="rounded-[calc(20px*var(--p-r,1))] bg-[var(--p-accent)] px-[18px] py-4 text-[var(--p-on-accent)]">
          <p dir="auto" className="text-xl font-semibold leading-snug">{textOf(x.name)}</p>
          {textOf(x.text) && (
            <p dir="auto" className="mt-1 whitespace-pre-line text-md leading-snug">
              {textOf(x.text)}
            </p>
          )}
          {/^\d{4}-\d{2}-\d{2}$/.test(textOf(x.until)) && (
            <p className="mt-2 text-sm">
              {t.until} {new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${textOf(x.until)}T12:00:00Z`))}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Hours({ content, lang, t }: { content: Record<string, unknown>; lang: 'en' | 'ar'; t: ProfileStrings }) {
  const now = useNow();
  const days = daysOf(content);
  const state = now && openAt(days, now, textOf(content.timezone) || undefined);
  const dayName = (n: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 7 + n)));
  return (
    <div className={`${PANEL} px-[18px] py-4`}>
      {/* Its place is kept until the visitor's time is known. */}
      <p className={`mb-3 inline-flex min-h-8 items-center rounded-[calc(11px*var(--p-r,1))] px-3 text-base font-semibold ${!state ? 'invisible' : state.open ? 'bg-[#1a7f45] text-white' : 'bg-[#7a2e29] text-white'}`} data-testid="open-now">
        {state?.open ? `${t.openNow} ${sayTime(state.until!, lang)}` : state?.opens ? `${t.opensAt} ${sayTime(state.opens, lang)}` : t.closedNow}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-md">
        {days.map((d, i) => (
          <div key={i} className="contents">
            <dt>{dayName(WEEK[i]!)}</dt>
            <dd className={d.on ? '' : 'text-[var(--p-muted)]'}>{d.on ? `${sayTime(d.from, lang)} ${t.to} ${sayTime(d.to, lang)}` : t.closed}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Branch({ item, t, onOpen }: { item: Item; t: ProfileStrings; onOpen: Open }) {
  const [name, address, phone] = [textOf(item.name), textOf(item.address), textOf(item.phone)];
  const map = safeHref(item.map) ?? (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, address].filter(Boolean).join(', '))}` : null);
  const button = 'inline-flex min-h-[44px] items-center gap-2 rounded-[calc(13px*var(--p-r,1))] px-3.5 text-base font-medium ring-1 ring-inset ring-[var(--p-line-strong)]';
  return (
    <li className={`${PANEL} px-4 py-3.5`}>
      <p dir="auto" className="text-md font-semibold leading-snug">{name || address}</p>
      {name && address && <p dir="auto" className="mt-0.5 text-base leading-snug text-[var(--p-muted)]">{address}</p>}
      {(map || phone) && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {map && (
            <a href={map} target="_blank" rel="noreferrer" onClick={(e) => onOpen(e, map, 'BRANCHES')} className={button}>
              <Icon name="map-pin" size={16} /> {t.directions}
            </a>
          )}
          {phone && (
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} onClick={(e) => onOpen(e, `tel:${phone}`, 'BRANCHES')} className={button}>
              <Icon name="phone" size={16} /> <bdi dir="ltr">{spacedPhone(phone)}</bdi>
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** Two pictures of one thing, the later one uncovered by dragging across. */
function Compare({ item, t }: { item: Item; t: ProfileStrings }) {
  const [at, setAt] = useState(50);
  const tag = 'pointer-events-none absolute bottom-2.5 rounded-[9px] bg-black/65 px-2.5 py-1 text-xs font-medium text-white';
  return (
    <figure>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[calc(20px*var(--p-r,1))] bg-[var(--p-elevated)]" dir="ltr">
        <Picture src={textOf(item.after)} className="absolute inset-0" />
        <span className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}>
          <Picture src={textOf(item.before)} />
        </span>
        <span aria-hidden className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white" style={{ left: `${at}%` }}>
          <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md" />
        </span>
        <span className={`${tag} left-2.5`}>{t.before}</span>
        <span className={`${tag} right-2.5`}>{t.after}</span>
        <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={`${t.before} / ${t.after}`} className="absolute inset-0 m-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0" />
      </div>
      {textOf(item.name) && (
        <figcaption dir="auto" className="mt-2 text-base font-medium">
          {textOf(item.name)}
        </figcaption>
      )}
    </figure>
  );
}
