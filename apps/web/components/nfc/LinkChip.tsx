'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { ChipCard, LinkChipResult } from '@vertex/shared';
import { Icon } from '@/components/Icon';
import { QRCode } from '@/components/QRCode';
import { ChipStage, ChipSteps } from '@/components/nfc/ChipStage';
import { useChipReader, type ReadChip } from '@/components/nfc/useChipReader';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { authFetch, openPost, type NfcTag } from '@/lib/client';
import { buzz, inChrome, isSamsungBrowser, sameUrl, type ChipDevice } from '@/lib/nfc';
import { tapUrl } from '@/lib/tap';

/** Written this many times without taking, the chip itself is the problem. */
const WRITE_TRIES = 3;
/** "Read" stays up long enough to be read. */
const SHOW_MS = 550;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const main = 'v-btn !h-[52px] w-full text-md';
const second = 'v-btn v-btn-ghost !h-[52px] w-full text-md !bg-surface hover:!bg-line';
const nameOf = (c: { name: string; slug: string }) => c.name || `/c/${c.slug}`;
const Actions = ({ children }: { children: React.ReactNode }) => <div className="mx-auto mt-6 max-w-[340px] space-y-2">{children}</div>;

/** What is sent with a chip besides its serial. */
export interface ChipDetails {
  hardwareType?: string;
  batchId?: string;
  assignedUserId?: string;
}

type Done = { result: LinkChipResult | null; serial: string; opens: 'yes' | 'unknown' | 'no' };
type Step =
  | { at: 'rest' }
  | { at: 'hold' }
  | { at: 'work'; stage: 'read' | 'link' | 'write'; serial: string }
  /** Linked, but it left before its address was written. */
  | { at: 'again'; done: Done }
  | { at: 'other'; chip: ReadChip; result: LinkChipResult }
  | { at: 'refused'; chip: ReadChip; message: string }
  | { at: 'done'; done: Done; checked?: boolean };

/**
 * Links a physical chip to a card, with every step said out loud: hold it,
 * read, linking, writing, done, or exactly what went wrong and what to do.
 *
 * The chip is linked first and written second: a chip that is refused (not
 * ours, someone else's) keeps whatever it carries. A chip that already holds
 * its address is not written at all.
 *
 * With no `cardId` the chip is only added to the workspace, for a pile of
 * them taken in one after another.
 */
export function LinkChip({
  cardId,
  tapped,
  typed,
  ticket,
  details,
  ready = true,
  onLinked,
  onClose,
  onAnother,
}: {
  cardId: string | null;
  /** A chip already tapped (it opened this page), so there is nothing to read. */
  tapped?: string;
  /** A serial typed in: linked straight away, and still to be tried on a phone. */
  typed?: string;
  /** Stands in for being signed in, on the browser this was carried to. */
  ticket?: string;
  details?: ChipDetails;
  /** Off while a card is still to be chosen. */
  ready?: boolean;
  onLinked?: () => void;
  onClose?: () => void;
  /** Back to where the chip was given, for another one. */
  onAnother?: () => void;
}) {
  const { t } = useTranslation('nfc');
  const [step, setStep] = useState<Step>({ at: 'rest' });
  const [added, setAdded] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const busy = useRef(false);
  const tries = useRef(0);
  const now = useRef(step);
  now.current = step;
  const target = useRef({ cardId, details });
  target.current = { cardId, details };

  // A chip named without reading it is linked, and nothing is written on it from here.
  const given = tapped ?? typed;
  const written: Done['opens'] | undefined = tapped ? 'yes' : typed ? 'unknown' : undefined;

  const reader = useChipReader((chip) => void onChip(chip));

  /** Writes the chip's address on it, or asks for it again when it moved away. */
  async function finish(done: Done, url: string | null) {
    const address = tapUrl(done.serial);
    if (sameUrl(url, address)) return arrive({ ...done, opens: 'yes' });
    setStep({ at: 'work', stage: 'write', serial: done.serial });
    if (await reader.write(address)) return arrive({ ...done, opens: 'yes' });
    tries.current += 1;
    if (tries.current >= WRITE_TRIES) return arrive({ ...done, opens: 'no' });
    buzz('bad');
    setStep({ at: 'again', done });
  }

  function arrive(done: Done) {
    buzz(done.opens === 'no' ? 'bad' : 'done');
    if (!done.result) setAdded((n) => n + 1);
    setStep({ at: 'done', done });
  }

  /** Links (or adds) the chip, then sees to what is written on it. */
  async function take(chip: ReadChip, opts: { replace?: boolean; written?: Done['opens'] } = {}) {
    if (busy.current) return;
    busy.current = true;
    tries.current = 0;
    const { cardId: to, details: d } = target.current;
    try {
      setStep({ at: 'work', stage: 'link', serial: chip.serial });
      let result: LinkChipResult | null = null;
      if (to) {
        result = ticket
          ? await openPost<LinkChipResult>('/nfc/tickets/link', { ticket, uid: chip.serial, replace: opts.replace })
          : await authFetch<LinkChipResult>('/nfc/tags/link', {
              method: 'POST',
              body: JSON.stringify({ uid: chip.serial, cardId: to, hardwareType: d?.hardwareType, batchId: d?.batchId, replace: opts.replace }),
            });
        if (result.state === 'other') {
          buzz('bad');
          setStep({ at: 'other', chip, result });
          return;
        }
      } else {
        await authFetch('/nfc/tags', { method: 'POST', body: JSON.stringify({ uid: chip.serial, ...d }) });
      }
      onLinked?.();
      const done: Done = { result, serial: chip.serial, opens: opts.written ?? 'unknown' };
      if (opts.written) arrive(done);
      else await finish(done, chip.url);
    } catch (e) {
      buzz('bad');
      setStep({ at: 'refused', chip, message: (e as Error).message });
    } finally {
      busy.current = false;
    }
  }

  async function onChip(chip: ReadChip) {
    const s = now.current;
    if (busy.current) return;
    if (s.at === 'again' && s.done.serial === chip.serial) {
      busy.current = true;
      buzz('read');
      await finish(s.done, chip.url);
      busy.current = false;
      return;
    }
    if (s.at === 'done') {
      // The same chip once more: a look at what it really holds.
      if (s.done.serial === chip.serial) {
        if (sameUrl(chip.url, tapUrl(chip.serial))) {
          buzz('done');
          setStep({ ...s, checked: true, done: { ...s.done, opens: 'yes' } });
        }
        return;
      }
      // Another one: the next of the pile.
    }
    if (s.at === 'other' || s.at === 'rest') return;
    busy.current = true;
    buzz('read');
    setStep({ at: 'work', stage: 'read', serial: chip.serial });
    await wait(SHOW_MS);
    busy.current = false;
    await take(chip);
  }

  const begin = useCallback(() => {
    setStep({ at: 'hold' });
    void reader.start();
  }, [reader.start]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => (onAnother ? onAnother() : reader.state === 'listening' ? setStep({ at: 'hold' }) : begin());

  useEffect(() => {
    if (typed) void take({ serial: typed, url: null }, { written });
    // Once for each serial typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  // Another card was chosen: what was said about the last one no longer holds.
  useEffect(() => {
    if (!busy.current) setStep((s) => (s.at === 'rest' || typed ? s : reader.state === 'off' ? { at: 'rest' } : { at: 'hold' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  async function publish(result: LinkChipResult) {
    setPublishing(true);
    setPublishError('');
    try {
      await authFetch(`/cards/${result.card.id}`, { method: 'PATCH', body: JSON.stringify({ isPublished: true }) });
      setStep((s) => (s.at === 'done' && s.done.result ? { ...s, done: { ...s.done, result: { ...s.done.result, card: { ...s.done.result.card, isPublished: true } } } } : s));
      onLinked?.();
    } catch (e) {
      setPublishError((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }


  if (step.at === 'done') {
    const { result, opens } = step.done;
    const live = !result || result.card.isPublished;
    const title = !result ? t('link.addedTitle') : !live ? t('link.draftTitle') : opens === 'no' ? t('link.unwrittenTitle') : step.checked ? t('link.checkedTitle') : result.state === 'already' ? t('link.alreadyTitle') : t('link.doneTitle');
    const name = result ? nameOf(result.card) : '';
    const body =
      opens === 'no'
        ? t('link.unwrittenBody')
        : !result
          ? t('link.addedBody', { count: added })
          : !live
            ? t('link.draftBody', { name })
            : step.checked
              ? t('link.checkedBody')
              : opens === 'unknown'
                ? t('link.tryBody', { name })
                : t('link.doneBody', { name });
    return (
      <ChipStage mood={opens === 'no' || !live ? 'bad' : 'good'} title={title} body={body}>
        <Actions>
          {result && !live && !ticket && (
            <button type="button" onClick={() => void publish(result)} disabled={publishing} className={main}>
              {publishing ? t('link.publishing') : t('link.publish')}
            </button>
          )}
          {onClose && live && (
            <button type="button" onClick={onClose} className={main}>
              {t('link.finish')}
            </button>
          )}
          {publishError && (
            <p role="alert" className="text-md text-red-700 dark:text-red-300">
              {publishError}
            </p>
          )}
          {result && live && (
            <a href={`/c/${result.card.slug}`} target="_blank" rel="noreferrer" className={onClose ? second : main}>
              <Icon name="external-link" size={16} /> {t('link.see')}
            </a>
          )}
          {!tapped && (typed || (reader.device === 'ready' && result)) && (
            <button type="button" onClick={again} className={second}>
              {t('link.another')}
            </button>
          )}
        </Actions>
      </ChipStage>
    );
  }

  if (step.at === 'other')
    return (
      <ChipStage mood="rest" title={t('link.otherTitle', { name: nameOf(step.result.other!) })} body={t('link.otherBody', { name: nameOf(step.result.card) })}>
        <Actions>
          <button type="button" onClick={() => void take(step.chip, { replace: true, written })} className={main}>
            {t('link.change')}
          </button>
          <button type="button" onClick={() => (tapped ? onClose?.() : again())} className={second}>
            {t('link.keep')}
          </button>
        </Actions>
      </ChipStage>
    );

  if (step.at === 'refused')
    return (
      <ChipStage mood="bad" title={t('link.refusedTitle')} body={step.message}>
        <Actions>
          <button type="button" onClick={() => void take(step.chip, { written })} className={main}>
            {t('link.retry')}
          </button>
          {!tapped && (
            <button type="button" onClick={again} className={second}>
              {t('link.anotherChip')}
            </button>
          )}
          <Link href="/help" className="flex min-h-11 items-center justify-center text-md font-medium text-accent">
            {t('link.help')}
          </Link>
        </Actions>
      </ChipStage>
    );

  if (step.at === 'work') {
    const at = ['read', 'link', 'write'].indexOf(step.stage);
    const steps = (['read', 'link', 'write'] as const).map((s, i) => ({
      label: t(`link.steps.${s === 'link' && !cardId ? 'add' : s}`),
      // Reading is over by the time there is anything to show.
      state: i < at || s === 'read' ? ('done' as const) : i === at ? ('now' as const) : ('next' as const),
    }));
    return (
      <ChipStage mood="busy" title={step.stage === 'read' ? t('link.readTitle') : step.stage === 'link' ? t(cardId ? 'link.linkingTitle' : 'link.addingTitle') : t('link.writingTitle')} body={given ? undefined : t('link.keepHolding')}>
        {!given && <ChipSteps steps={steps} />}
      </ChipStage>
    );
  }

  // A chip that opened this page: only the card is left to confirm.
  if (tapped)
    return (
      <ChipStage mood="rest" title={t('link.tappedTitle')} body={t('link.tappedBody')}>
        <Actions>
          <button type="button" disabled={!ready} onClick={() => void take({ serial: tapped, url: null }, { written: 'yes' })} className={main}>
            {t('link.linkIt')}
          </button>
        </Actions>
      </ChipStage>
    );

  if (reader.device && reader.device !== 'ready') return (
      <Elsewhere
        device={reader.device}
        cardId={ready ? cardId : null}
        ready={ready}
        carried={!!ticket}
        onLinked={(serial, card) => {
          onLinked?.();
          arrive({ result: { state: 'linked', tagId: '', card }, serial, opens: 'yes' });
        }}
      />
    );

  if (reader.problem)
    return (
      <ChipStage mood="bad" title={t(`link.problems.${reader.problem}.title`)} body={t(`link.problems.${reader.problem}.body`)}>
        <Actions>
          <button type="button" onClick={begin} className={main}>
            {t('link.retry')}
          </button>
        </Actions>
      </ChipStage>
    );

  if (step.at === 'again' || step.at === 'hold') {
    const asking = reader.state !== 'listening';
    const lost = step.at === 'again';
    return (
      <ChipStage
        mood={reader.badRead && !asking ? 'bad' : 'wait'}
        title={asking ? t('link.askingTitle') : reader.badRead ? t('link.badTitle') : lost ? t('link.againTitle') : t('link.holdTitle')}
        body={asking ? t('link.askingBody') : reader.badRead ? t('link.badBody') : lost ? t('link.againBody') : t('link.holdBody')}
      >
        {reader.slow && !reader.badRead && (
          <ul className="mx-auto mt-5 max-w-[340px] space-y-1.5 rounded-[18px] bg-surface px-4 py-3.5 text-start text-md leading-relaxed text-ink">
            {(['on', 'place', 'cover'] as const).map((k) => (
              <li key={k} className="flex gap-2.5">
                <Icon name="check" size={16} className="mt-1 shrink-0 text-accent" /> {t(`link.tips.${k}`)}
              </li>
            ))}
          </ul>
        )}
        <Actions>
          <button
            type="button"
            onClick={() => {
              reader.stop();
              setStep({ at: 'rest' });
            }}
            className={second}
          >
            {t('link.stop')}
          </button>
        </Actions>
      </ChipStage>
    );
  }

  return (
    <ChipStage mood="rest" title={t('link.restTitle')} body={t('link.restBody')}>
      <Actions>
        <button type="button" onClick={begin} disabled={!ready || !reader.device} className={main}>
          {t('link.start')}
        </button>
        {!ready && <p className="text-md text-muted">{t('link.chooseFirst')}</p>}
      </Actions>
    </ChipStage>
  );
}

/**
 * Where the page itself can't read a chip: what works there instead. Another
 * Android browser, and a computer, hand the job to Chrome on a phone with a
 * ticket for this one card, so nobody signs in again; this page then notices
 * the chip was linked and says so.
 */
function Elsewhere({
  device,
  cardId,
  ready,
  carried,
  onLinked,
}: {
  device: Exclude<ChipDevice, 'ready'>;
  cardId: string | null;
  ready: boolean;
  /** Already carried here, and still no browser that reads chips. */
  carried: boolean;
  onLinked: (serial: string, card: ChipCard) => void;
}) {
  const { t } = useTranslation('nfc');
  const { locale } = useLocale();
  const hands = device === 'android' || device === 'computer';
  const [ticket, setTicket] = useState<{ cardId: string; value: string } | null>(null);
  const [failed, setFailed] = useState('');
  const [copied, setCopied] = useState(false);
  const told = useRef(onLinked);
  told.current = onLinked;

  useEffect(() => {
    if (!hands || carried || !cardId) return;
    let on = true;
    const ask = () =>
      authFetch<{ ticket: string; expiresIn: number }>('/nfc/tickets', { method: 'POST', body: JSON.stringify({ cardId }) }).then(
        (r) => {
          if (!on) return;
          setFailed('');
          setTicket({ cardId, value: r.ticket });
        },
        (e: Error) => on && setFailed(e.message),
      );
    void ask();
    // A page left open keeps a link that works.
    const again = setInterval(() => void ask(), 20 * 60_000);
    return () => {
      on = false;
      clearInterval(again);
    };
  }, [hands, carried, cardId]);

  // Watches for the chip linked over there, while this page is the one looked at.
  useEffect(() => {
    if (!hands || carried || !cardId) return;
    let before: Set<string> | null = null;
    let on = true;
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      const linked = (await authFetch<NfcTag[]>('/nfc/tags').catch(() => null))?.filter((x) => x.cardId === cardId && x.status === 'ACTIVE');
      if (!on || !linked) return;
      const fresh = before && linked.find((x) => !before!.has(x.uid));
      // What was there a moment ago, so one taken off and linked again counts too.
      before = new Set(linked.map((x) => x.uid));
      if (!fresh) return;
      on = false;
      const card = await authFetch<{ id: string; slug: string; isPublished: boolean; vcardData: Record<string, unknown> | null }>(`/cards/${cardId}`).catch(() => null);
      if (card) told.current(fresh.uid, { id: card.id, slug: card.slug, isPublished: card.isPublished, name: typeof card.vcardData?.fullName === 'string' ? card.vcardData.fullName : '' });
    };
    void look();
    const timer = setInterval(() => void look(), 4000);
    document.addEventListener('visibilitychange', look);
    return () => {
      on = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [hands, carried, cardId]);

  const { origin } = window.location;
  // Without a card (a pile for later), or carried here already, it is this very page that goes on there.
  const url = carried ? window.location.href : cardId ? (ticket?.cardId === cardId ? `${origin}/link-chip?k=${ticket.value}&l=${locale}` : null) : ready ? `${origin}/tags?add=1` : null;

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // not allowed here
    }
  }
  const waiting = failed ? (
    <p role="alert" className="mt-5 text-md text-red-700 dark:text-red-300">
      {failed}
    </p>
  ) : !ready ? (
    <p className="mt-5 text-md font-medium text-ink">{t('link.chooseFirst')}</p>
  ) : null;

  if (device === 'computer')
    return (
      <ChipStage mood="rest" title={t('link.computerTitle')} body={t('link.computerBody')}>
        {waiting ?? (
          <div className="mx-auto mt-5 w-fit rounded-[18px] bg-white p-3">{url ? <QRCode value={url} size={184} /> : <div className="v-skeleton h-[184px] w-[184px] rounded-[10px]" />}</div>
        )}
      </ChipStage>
    );
  if (device === 'iphone')
    return (
      <ChipStage mood="wait" title={t('link.iphoneTitle')} body={t('link.iphoneBody')}>
        <p className="mx-auto mt-4 max-w-[340px] text-md leading-relaxed text-muted">{t(carried ? 'link.iphoneCarried' : 'link.iphoneElse')}</p>
      </ChipStage>
    );
  if (device === 'insecure') return <ChipStage mood="rest" title={t('link.insecureTitle')} body={t('link.insecureBody')} />;
  return (
    <ChipStage mood="rest" title={t(isSamsungBrowser(navigator.userAgent) ? 'link.samsungTitle' : 'link.androidTitle')} body={t('link.androidBody')}>
      {waiting ?? (
        <Actions>
          <a href={url ? inChrome(url) : undefined} aria-disabled={!url} className={`${main} ${url ? '' : 'pointer-events-none opacity-60'}`}>
            {t('link.inChrome')}
          </a>
          <button type="button" onClick={() => void copy()} disabled={!url} className={second}>
            <Icon name={copied ? 'check' : 'copy'} size={16} /> {t(copied ? 'link.copied' : 'link.copyLink')}
          </button>
          {!carried && <p className="pt-3 text-md leading-relaxed text-muted">{t('link.orHold')}</p>}
        </Actions>
      )}
    </ChipStage>
  );
}
