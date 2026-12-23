'use client';

import { Icon } from '@/components/Icon';
import { FieldError } from '@/components/ui/FieldError';

/** A labelled field, its problem said under it. */
export function Field({ label, hint, error, errorId, children }: { label: string; hint?: string; error?: string | null; errorId?: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex items-baseline gap-1.5 text-sm text-muted">
        {label}
        {hint && <span className="text-xs text-faint">· {hint}</span>}
      </span>
      {children}
      {errorId && <FieldError id={errorId}>{error}</FieldError>}
    </label>
  );
}

/** One row of a part, closed until it is tapped: what it is, and what it holds. */
export function Fold({
  title,
  hint,
  icon,
  id,
  open,
  onOpen,
  children,
  testId = 'studio-fold',
}: {
  title: string;
  hint?: string;
  icon?: string;
  id?: string;
  open?: boolean;
  onOpen?: (open: boolean) => void;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <details
      id={id}
      open={open}
      onToggle={(e) => onOpen?.(e.currentTarget.open)}
      className="group scroll-mt-4 rounded-[18px] bg-elevated [&_summary::-webkit-details-marker]:hidden"
      data-testid={testId}
    >
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 rounded-[18px] px-4 py-2.5">
        {icon && <Icon name={icon} size={18} className="shrink-0 text-muted" />}
        <span className="min-w-0 flex-1">
          <span className="block text-md font-medium text-ink">{title}</span>
          {hint && <span className="line-clamp-1 block text-xs text-muted">{hint}</span>}
        </span>
        <Icon name="chevron-down" size={16} className="shrink-0 text-faint transition-transform group-open:rotate-180" />
      </summary>
      {/* White inside, so the grey fields stand out. */}
      <div className="mx-1.5 pb-1.5">
        <div className="rounded-[14px] bg-surface px-3.5 py-4">{children}</div>
      </div>
    </details>
  );
}

export function RowButton({
  label,
  onClick,
  disabled,
  pressed,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] transition-colors disabled:opacity-30 sm:h-9 sm:w-9 ${
        danger ? 'text-muted hover:bg-red-500/10 hover:text-red-600' : 'text-muted hover:bg-elevated hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
