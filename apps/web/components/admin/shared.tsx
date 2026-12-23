'use client';

import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { SearchField as PageSearch } from '@/components/ui/Page';

export type Plan = 'FREE' | 'PERSONAL' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';
export const PLANS: Plan[] = ['FREE', 'PERSONAL', 'PRO', 'BUSINESS', 'ENTERPRISE'];

export interface AdminOrg {
  id: string;
  name: string;
  slug: string;
  plan: Plan;
  isActive: boolean;
  createdAt: string;
  owner: { id: string; name: string | null; email: string } | null;
  membersCount: number;
  cardsCount: number;
  nfcCount: number;
  leadsCount: number;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  isSuperAdmin: boolean;
  /** Signs in with a code from an authenticator app too. */
  twoFactorEnabled?: boolean;
  organizations: { id: string; name: string; role: string; status: string }[];
  cardsCount: number;
  leadsCount: number;
}

/** The label above a control in the console's sheets. */
export function Field({ label, hint, htmlFor, children }: { label: string; hint?: React.ReactNode; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-base font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm leading-relaxed text-muted">{hint}</p>}
    </div>
  );
}

export function Notice({ tone = 'neutral', children, onDismiss }: { tone?: 'neutral' | 'success' | 'danger'; children: React.ReactNode; onDismiss?: () => void }) {
  const { t } = useTranslation('admin');
  const tones = {
    neutral: 'bg-surface text-muted max-md:bg-elevated',
    success: 'bg-emerald-500/[0.07] text-emerald-800 dark:text-emerald-300',
    danger: 'bg-red-500/[0.06] text-red-700 dark:text-red-300',
  };
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`mb-4 flex items-start gap-3 rounded-[16px] px-4 py-3 text-md leading-relaxed ${tones[tone]}`}>
      <Icon name={tone === 'success' ? 'check' : tone === 'danger' ? 'alert' : 'info'} size={17} className="mt-[3px] shrink-0" />
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {onDismiss && (
        <button onClick={onDismiss} aria-label={t('close')} className="-my-1.5 -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] hover:bg-black/5 dark:hover:bg-white/5">
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  );
}

/** The app's own search box, by the name the console's sections call it with. */
export function SearchField({ value, onChange, placeholder, className = '' }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return <PageSearch label={placeholder} value={value} onChange={onChange} className={className} />;
}

/** Filters, of which one is on at a time. */
export function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 md:mx-0 md:px-0">
      {options.map((o) => (
        <button
          key={o.key}
          role="radio"
          aria-checked={value === o.key}
          onClick={() => onChange(o.key)}
          className="v-pick v-pick-page shrink-0"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A random password an admin can hand over, readable and hard to guess. */
export function generatePassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

/** A password field shown in the clear, with a button that fills in a strong one. */
export function PasswordField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation('admin');
  return (
    <div className="flex gap-2">
      <input id={id} dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" spellCheck={false} className="v-field min-w-0 flex-1 font-mono text-md rtl:text-right" />
      <button type="button" onClick={() => onChange(generatePassword())} className="v-btn v-btn-ghost shrink-0">
        <Icon name="refresh" size={16} /> {t('workspaces.form.generate')}
      </button>
    </div>
  );
}

export const PLAN_BADGE: Record<string, string> = {
  FREE: 'v-badge-neutral',
  PERSONAL: 'v-badge-accent',
  PRO: 'v-badge-accent',
  BUSINESS: 'v-badge-accent',
  ENTERPRISE: 'v-badge-success',
};
