'use client';

import { useEffect, useRef, useState } from 'react';

export type PartField = {
  key: string;
  label: string;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  maxLength?: number;
  autoComplete?: string;
};

/**
 * The fields of one part of the card, in its sheet. What is typed stays here
 * and reaches the card a moment after typing stops (or at once when the field
 * is left or the sheet closes), so each key does not redraw the whole Studio
 * and its preview: on a phone that is the difference between typing that
 * keeps up and typing that lags.
 */
export function PartFields({
  fields,
  values,
  onCommit,
  delay = 300,
}: {
  fields: PartField[];
  values: Record<string, string | undefined>;
  onCommit: (patch: Record<string, string>) => void;
  delay?: number;
}) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])));
  const pending = useRef<Record<string, string> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) {
      const patch = pending.current;
      pending.current = null;
      commitRef.current(patch);
    }
  };
  // Closing the sheet keeps what was typed: Escape is caught before the sheet's own handler closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && flush();
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (key: string, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    pending.current = { ...(pending.current ?? {}), [key]: value };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };

  return (
    <div className="space-y-4">
      {fields.map((f) => {
        const id = `part-${f.key}`;
        const common = {
          id,
          value: draft[f.key],
          placeholder: f.placeholder,
          maxLength: f.maxLength,
          onBlur: flush,
          className: f.multiline ? 'v-field min-h-40' : 'v-field',
        };
        return (
          <div key={f.key} className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-ink">
              {f.label}
            </label>
            {f.hint && <p className="text-xs text-faint">{f.hint}</p>}
            {f.multiline ? (
              <textarea {...common} onChange={(e) => change(f.key, e.target.value)} />
            ) : (
              <input {...common} autoComplete={f.autoComplete} enterKeyHint="next" onChange={(e) => change(f.key, e.target.value)} />
            )}
          </div>
        );
      })}
    </div>
  );
}
