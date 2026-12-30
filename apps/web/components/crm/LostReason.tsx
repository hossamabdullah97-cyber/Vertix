'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOST_REASONS, type LostReason } from '@vertex/shared';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/ui/Sheet';

/** Why a deal was lost, in one tap: what the company report adds up. */
export function LostReasonSheet({ open, who, value, onClose, onPick, skip = true }: { open: boolean; who: string; value?: LostReason | null; onClose: () => void; onPick: (reason: LostReason) => unknown; skip?: boolean }) {
  const { t } = useTranslation('company');
  const [picked, setPicked] = useState<LostReason | null>(value ?? null);
  useEffect(() => {
    if (open) setPicked(value ?? null);
  }, [open, value]);
  return (
    <Sheet above open={open} onClose={onClose} closeLabel={t('people.close')} title={t('ask.title')} subtitle={who || undefined}>
      <div role="radiogroup" aria-label={t('ask.title')} className="space-y-2">
        {LOST_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={picked === r}
            onClick={() => {
              setPicked(r);
              onPick(r);
            }}
            className={`flex min-h-[52px] w-full items-center gap-2.5 rounded-[15px] px-4 text-start text-md font-medium text-ink transition-colors ${picked === r ? 'bg-accent/[0.09] ring-2 ring-inset ring-accent' : 'bg-elevated hover:bg-ink/[0.07]'}`}
          >
            {t(`lost.${r}`)}
            {picked === r && <Icon name="check" size={18} className="ms-auto text-accent" />}
          </button>
        ))}
      </div>
      {skip && (
        <button type="button" onClick={onClose} className="mx-auto mt-3 flex min-h-11 items-center px-4 text-md text-muted hover:text-ink">
          {t('ask.skip')}
        </button>
      )}
    </Sheet>
  );
}
