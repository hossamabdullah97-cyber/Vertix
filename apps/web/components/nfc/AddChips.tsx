'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { CardThumb } from '@/components/cards/CardThumb';
import { LinkChip, type ChipDetails } from '@/components/nfc/LinkChip';
import { Segments } from '@/components/ui/Page';
import { Sheet } from '@/components/ui/Sheet';
import { authFetch, type Card, type Member } from '@/lib/client';

const HARDWARE = ['CARD', 'STICKER', 'KEYCHAIN', 'WRISTBAND', 'OTHER'] as const;
type Hardware = (typeof HARDWARE)[number];
type Mode = 'tap' | 'type' | 'paste';
/** In the list of cards: take the chip in now, link it another day. */
const LATER = 'later';

export const cardName = (c: Card) => ((c.vcardData?.fullName as string) || '').trim() || `/c/${c.slug}`;

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-base text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm leading-relaxed text-muted">{hint}</span>}
    </label>
  );
}

/**
 * Chips coming in. One card and one tap is what most people need, so that is
 * what it opens on; a serial typed in, a delivery list, and the kind, batch
 * and holder are there for whoever handles stock. Only chips the platform
 * issued to this workspace are accepted.
 */
export function AddChips({
  open,
  onClose,
  cards,
  members,
  isEmployee,
  onAdded,
  cardId: asked,
  tapped,
}: {
  open: boolean;
  onClose: () => void;
  /** null while they load. */
  cards: Card[] | null;
  members: Member[];
  isEmployee: boolean;
  onAdded: () => void;
  /** The card this was opened for. */
  cardId?: string;
  /** The chip that opened this page, tapped by whoever holds it. */
  tapped?: string;
}) {
  const { t } = useTranslation('nfc');
  const [mode, setMode] = useState<Mode>('tap');
  const [chosen, setChosen] = useState('');
  const [hardware, setHardware] = useState<Hardware>('CARD');
  const [batchId, setBatchId] = useState('');
  const [holder, setHolder] = useState('');
  const [uid, setUid] = useState('');
  const [typed, setTyped] = useState('');
  const [uids, setUids] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ created: number; requested: number; rejected: { uid: string; reason: string }[] } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode('tap');
    setTyped('');
    setUid('');
    setError('');
    setResult(null);
  }, [open]);
  useEffect(() => {
    if (!open || !cards) return;
    // With one card there is nothing to ask.
    setChosen(asked && cards.some((c) => c.id === asked) ? asked : cards.length === 1 ? cards[0]!.id : '');
  }, [open, asked, cards]);

  async function addMany(e: React.FormEvent) {
    e.preventDefault();
    const list = uids.split(/\s*\n\s*/).map((s) => s.trim()).filter(Boolean);
    if (!list.length) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await authFetch<{ created: number; requested: number; rejected?: { uid: string; reason: string }[] }>('/nfc/tags/batch', {
        method: 'POST',
        body: JSON.stringify({ uids: list, hardwareType: hardware, batchId: batchId || undefined, assignedUserId: holder || undefined }),
      });
      setResult({ created: res.created, requested: res.requested, rejected: res.rejected ?? [] });
      if (res.created > 0) {
        setUids('');
        onAdded();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const modes = (['tap', 'type', 'paste'] as const).filter((m) => m !== 'paste' || !isEmployee);
  const later = chosen === LATER;
  const card = cards?.find((c) => c.id === chosen);
  // Kind, batch and holder are asked only of a chip going into stock.
  const details: ChipDetails = later ? { hardwareType: hardware, batchId: batchId || undefined, assignedUserId: holder || undefined } : {};
  const linking = { cardId: later ? null : chosen || null, details, ready: !!chosen, onLinked: onAdded };

  const stock = () => (
    <details className="group rounded-[18px] bg-elevated px-4">
      <summary className="flex min-h-[52px] cursor-pointer items-center text-md font-medium text-ink">{t('addSheet.more')}</summary>
      <div className="space-y-4 pb-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('addSheet.hardware')}>
            <select className="v-field !bg-surface" value={hardware} onChange={(e) => setHardware(e.target.value as Hardware)}>
              {HARDWARE.map((h) => (
                <option key={h} value={h}>
                  {t(`hardwareType.${h.toLowerCase()}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('addSheet.batch')}>
            <input dir="ltr" className="v-field !bg-surface rtl:text-right" value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder={t('addSheet.batchPlaceholder')} />
          </Field>
        </div>
        {!isEmployee && members.length > 0 && (
          <Field label={t('addSheet.holder')}>
            <select className="v-field !bg-surface" value={holder} onChange={(e) => setHolder(e.target.value)}>
              <option value="">{t('details.noHolder')}</option>
              {members.map((m) => (
                <option key={m.user.id} value={m.user.id}>
                  {m.user.name || m.user.email}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
    </details>
  );

  return (
    <Sheet open={open} onClose={onClose} closeLabel={t('actions.close')} title={t('addSheet.title')} subtitle={t(mode === 'paste' ? 'addSheet.subtitle' : 'link.subtitle')}>
      <div className="space-y-5">
        {cards && cards.length === 0 && mode !== 'paste' ? (
          <div className="rounded-[26px] bg-elevated px-5 py-8 text-center">
            <p className="text-2xl font-semibold text-ink">{t('link.noCardTitle')}</p>
            <p className="mx-auto mt-1.5 max-w-[320px] text-md leading-relaxed text-muted">{t(tapped ? 'link.noCardTapped' : 'link.noCardBody')}</p>
            <Link href="/cards?new=1" className="v-btn mx-auto mt-6 !h-[52px] px-7 text-md">
              {t('link.makeCard')}
            </Link>
          </div>
        ) : (
          <>
            {mode !== 'paste' && (
              <div>
                <p className="mb-1.5 text-base text-muted">{t('link.opens')}</p>
                {cards && cards.length === 1 && isEmployee ? (
                  <p className="flex min-h-[64px] items-center gap-3.5 rounded-[18px] bg-elevated px-3.5 text-lg font-semibold text-ink">
                    <CardThumb card={cards[0]!} tall /> {cardName(cards[0]!)}
                  </p>
                ) : (
                  <div className="flex items-center gap-3">
                    {card && <CardThumb card={card} tall />}
                    <select aria-label={t('link.opens')} className="v-field min-w-0 flex-1" value={chosen} disabled={!cards} onChange={(e) => setChosen(e.target.value)}>
                      <option value="" disabled>
                        {t('link.choose')}
                      </option>
                      {(cards ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {cardName(c)}
                        </option>
                      ))}
                      {!isEmployee && !tapped && <option value={LATER}>{t('link.later')}</option>}
                    </select>
                  </div>
                )}
              </div>
            )}

            {mode === 'tap' && <LinkChip key={tapped ?? 'read'} tapped={tapped} onClose={onClose} {...linking} />}

            {mode === 'type' &&
              (typed ? (
                <LinkChip key={typed} typed={typed} onClose={onClose} onAnother={() => (setTyped(''), setUid(''))} {...linking} />
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (uid.trim() && chosen) setTyped(uid.trim());
                  }}
                  className="space-y-3"
                >
                  <Field label={t('addSheet.type.uid')} hint={t('addSheet.type.hint')}>
                    <input dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} className="v-field font-mono rtl:text-right" value={uid} onChange={(e) => setUid(e.target.value)} placeholder="04:A1:B2:C3:D4:E5:F6" required />
                  </Field>
                  <button disabled={!uid.trim() || !chosen} className="v-btn !h-[52px] w-full text-md disabled:opacity-60">
                    {t(later ? 'addSheet.type.add' : 'link.linkIt')}
                  </button>
                  {!chosen && <p className="text-center text-md text-muted">{t('link.chooseFirst')}</p>}
                </form>
              ))}
          </>
        )}

        {mode === 'paste' && (
          <form onSubmit={addMany} className="space-y-3">
            <Field label={t('addSheet.paste.uids')} hint={t('addSheet.paste.hint')}>
              <textarea
                dir="ltr"
                rows={6}
                className="v-field !h-auto py-2 font-mono rtl:text-right"
                value={uids}
                onChange={(e) => setUids(e.target.value)}
                placeholder={'04:A1:B2:C3:D4:E5:01\n04:A1:B2:C3:D4:E5:02'}
              />
            </Field>
            {stock()}
            <button disabled={busy || !uids.trim()} className="v-btn !h-[52px] w-full text-md disabled:opacity-60">
              {busy ? t('addSheet.adding') : t('addSheet.paste.add')}
            </button>
            {result && (
              <div role="status" className="rounded-[14px] bg-elevated px-3.5 py-3 text-md">
                <p className="text-ink">{t('addSheet.paste.result', { created: result.created, requested: result.requested })}</p>
                {result.rejected.length > 0 && (
                  <ul className="mt-2 space-y-1 text-base text-muted">
                    {result.rejected.map((r) => (
                      <li key={r.uid} className="flex flex-wrap gap-x-2">
                        <span dir="ltr" className="font-mono text-ink">
                          {r.uid}
                        </span>
                        <span>{t(`addSheet.paste.reasons.${r.reason}`, r.reason)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {error && (
              <p role="alert" className="text-base text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
          </form>
        )}

        {later && mode !== 'paste' && stock()}

        {!tapped && (
          <div className="border-t border-line pt-5">
            <Segments
              full
              label={t('addSheet.how')}
              options={modes.map((id) => ({ id, label: t(`addSheet.modes.${id}`) }))}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setTyped('');
                setError('');
              }}
            />
          </div>
        )}
      </div>
    </Sheet>
  );
}
