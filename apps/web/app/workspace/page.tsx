'use client';

import { can, canChangeRoles } from '@/lib/permissions';
import { SsoSettings } from '@/components/workspace/SsoSettings';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { authFetch, getActiveOrgId, getToken, orgSecurity, saveJson, uploadImage, type Me, type OrgSecurity } from '@/lib/client';
import { CardThumb } from '@/components/cards/CardThumb';
import { Toggle } from '@/components/ui/Toggle';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatDate, formatNumber } from '@/lib/format';
import AppShell from '@/components/AppShell';
import { ErrorBar, Segments, Tabs } from '@/components/ui/Page';
import { Icon } from '@/components/Icon';
import { OrgMark, ORG_UPDATED } from '@/components/OrgMark';
import { ImageUpload } from '@/components/ImageUpload';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { gated } from '@/components/AccessGate';

type Section = 'general' | 'brand' | 'files' | 'security' | 'sso';
const SECTIONS: Section[] = ['general', 'brand', 'files', 'security', 'sso'];
const SWATCHES = ['#2563eb', '#1d4ed8', '#0ea5e9', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#475569', '#0a0a0a'];

interface Org {
  id: string;
  name: string;
  slug: string;
  plan: string;
  kind?: 'PERSONAL' | 'TEAM';
  branding: Record<string, unknown> | null;
  settings: Record<string, unknown> | null;
}

interface Asset {
  id: string;
  name: string;
  url: string;
  mimeType: string | null;
  size: number;
  createdAt: string;
  uploader: { name: string | null; email: string } | null;
}

/**
 * The workspace's own settings, and only ones the product acts on: its name,
 * the defaults new cards start from, its brand mark, and its shared files.
 * People live on the Team page and plans on Billing.
 */
function WorkspaceSettingsPage() {
  const router = useRouter();
  const { t } = useTranslation('organizations');
  const [section, setSection] = useState<Section>('general');
  const [org, setOrg] = useState<Org | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [personal, setPersonal] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  }

  const load = useCallback(async () => {
    const [o, m] = await Promise.all([authFetch<Org>('/orgs/current'), authFetch<Me>('/auth/me')]);
    setOrg(o);
    setMe(m);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    const s = new URLSearchParams(window.location.search).get('section') as Section | null;
    if (s && SECTIONS.includes(s)) setSection(s);
    if (!getActiveOrgId()) {
      setPersonal(true);
      return;
    }
    load().catch((e) => setError((e as Error).message));
  }, [router, load]);

  function choose(next: Section) {
    setSection(next);
    const url = new URL(window.location.href);
    const w = url.searchParams.get('w');
    url.search = next === 'general' ? '' : `?section=${next}`;
    // The workspace the address names stays in it.
    if (w) url.searchParams.set('w', w);
    window.history.replaceState(null, '', url);
  }

  /** PATCH /orgs/current; settings and branding are merged so no other key is lost. */
  const save = useCallback(
    async (patch: { name?: string; settings?: Record<string, unknown>; branding?: Record<string, unknown> }, done: string) => {
      if (!org) return;
      setError('');
      const body: Record<string, unknown> = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.settings) body.settings = { ...(org.settings ?? {}), ...patch.settings };
      if (patch.branding) body.branding = { ...(org.branding ?? {}), ...patch.branding };
      try {
        const updated = await authFetch<Org>('/orgs/current', { method: 'PATCH', body: JSON.stringify(body) });
        setOrg(updated);
        window.dispatchEvent(new Event(ORG_UPDATED));
        flash(done);
      } catch (e) {
        setError((e as Error).message);
        throw e;
      }
    },
    [org],
  );

  const canEdit = can(me, 'workspace', 'full');
  const canManageFiles = can(me, 'workspace', 'basic');

  if (personal) {
    return (
      <AppShell title={t('title')}>
        <div className="v-card mx-auto max-w-[520px] px-6 py-10 text-center">
          <p className="text-md leading-relaxed text-muted">{t('personal')}</p>
        </div>
      </AppShell>
    );
  }

  // A person's own workspace: its settings are theirs, and there are no members to hold to two-step verification.
  const own = org?.kind === 'PERSONAL';
  const title = own ? t('titlePersonal') : t('title');

  return (
    <AppShell title={title}>
      <Tabs
        label={title}
        tabs={SECTIONS.filter((s) => (s === 'security' ? canEdit && !own : s === 'sso' ? canChangeRoles(me) && !own : true)).map((id) => ({ id, label: t(`sections.${id}`) }))}
        value={section}
        onChange={choose}
      />

      {!canEdit && me && section !== 'files' && section !== 'security' && section !== 'sso' && <p className="mt-4 rounded-[14px] bg-elevated px-4 py-3 text-md text-muted">{t('readOnly')}</p>}

      {error && <ErrorBar onDismiss={() => setError('')}>{error}</ErrorBar>}

      <div className={`mt-4 md:mt-5 ${section === 'general' ? '' : 'max-w-[1100px]'}`}>
        {!org ? (
          <div className="space-y-4">
            <div className="v-skeleton h-40 w-full rounded-[20px]" />
            <div className="v-skeleton h-32 w-full rounded-[20px]" />
          </div>
        ) : section === 'general' ? (
          <General org={org} canEdit={canEdit} onSave={save}>
            {me?.role === 'OWNER' && <ExportWorkspace org={org} onError={setError} />}
            {me?.role === 'OWNER' && own && (
              <ConvertToTeam
                onDone={(updated) => {
                  setOrg(updated);
                  window.dispatchEvent(new Event(ORG_UPDATED));
                  window.location.href = '/team';
                }}
                onError={setError}
              />
            )}
          </General>
        ) : section === 'brand' ? (
          <Brand org={org} canEdit={canEdit} onSave={save} />
        ) : section === 'security' ? (
          canEdit ? <Security me={me} onDone={flash} onError={setError} /> : null
        ) : section === 'sso' ? (
          canChangeRoles(me) && !own ? <SsoSettings onDone={flash} onError={setError} /> : null
        ) : (
          <Files canManage={canManageFiles} onDone={flash} onError={setError} />
        )}
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className="fixed inset-x-0 bottom-[calc(1.5rem+var(--v-dock,0px))] z-[110] mx-auto flex w-fit items-center gap-2 rounded-[14px] bg-[#17171a] ring-1 ring-white/10 px-3.5 py-2.5 text-md font-medium text-white shadow-lg"
          >
            <Icon name="check" size={16} /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}

type SaveFn = (patch: { name?: string; settings?: Record<string, unknown>; branding?: Record<string, unknown> }, done: string) => Promise<void>;

/** A settings block: a heading and hint on one side, the controls on the other. */
function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-line py-5 last:border-b-0 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-1 text-sm leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function General({ org, canEdit, onSave, children }: { org: Org; canEdit: boolean; onSave: SaveFn; children?: React.ReactNode }) {
  const { t } = useTranslation('organizations');
  const [name, setName] = useState(org.name);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const language = org.settings?.language === 'ar' ? 'ar' : 'en';

  useEffect(() => setName(org.name), [org.name]);

  const dirty = name.trim() !== '' && name.trim() !== org.name;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
    <div className="v-card px-5">
      <Row title={t('general.name')} hint={t('general.nameHint')}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dirty) return;
            setBusy(true);
            await onSave({ name: name.trim() }, t('toasts.saved')).catch(() => {});
            setBusy(false);
          }}
          className="flex flex-wrap gap-2"
        >
          <input aria-label={t('general.name')} className="v-field min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} maxLength={120} required />
          {canEdit && (
            <button disabled={!dirty || busy} className="v-btn !h-[52px] shrink-0 disabled:opacity-50 sm:!h-12">
              {busy ? t('saving') : t('save')}
            </button>
          )}
        </form>
      </Row>

      <Row title={t('general.language')} hint={t('general.languageHint')}>
        <Segments
          label={t('general.language')}
          options={[
            { id: 'en', label: 'English' },
            { id: 'ar', label: 'العربية' },
          ]}
          value={language}
          onChange={(l) => void (language !== l && onSave({ settings: { language: l } }, t('toasts.saved')).catch(() => {}))}
          disabled={!canEdit}
        />
      </Row>

      <Row title={t('general.privacy')} hint={t('general.privacyHint')}>
        <PrivacyLink org={org} canEdit={canEdit} onSave={onSave} />
      </Row>

    </div>
    {/* What is looked up more than changed. */}
    <div className="v-card px-5 xl:[&>div]:grid-cols-[minmax(0,1fr)] xl:[&>div]:gap-3">
      <Row title={t('general.plan')} hint={t('general.planHint')}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="v-badge v-badge-neutral">{t(`plans.${org.plan}`, org.plan)}</span>
          <Link href="/billing" className="v-hit text-md font-medium text-accent hover:underline">
            {t('general.billing')}
          </Link>
        </div>
      </Row>

      <Row title={t('general.id')} hint={t('general.idHint')}>
        <div className="flex items-center gap-2">
          <span dir="ltr" title={org.id} className="flex h-11 min-w-0 flex-1 items-center rounded-[14px] bg-elevated px-4 font-mono text-sm text-muted rtl:text-right">
            <span className="truncate">{org.id}</span>
          </span>
          <button
            onClick={() =>
              navigator.clipboard
                ?.writeText(org.id)
                .then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
                .catch(() => {})
            }
            className="v-btn v-btn-ghost shrink-0 !h-11 sm:!h-11"
          >
            <Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? t('copied') : t('copy')}
          </button>
        </div>
      </Row>
      {children}
    </div>
    </div>
  );
}

/** The privacy policy cards link to under their contact form. */
/** The whole workspace as a file, for its owner to keep or take elsewhere. */
function ExportWorkspace({ org, onError }: { org: Org; onError: (m: string) => void }) {
  const { t } = useTranslation('organizations');
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      saveJson(await authFetch('/orgs/current/export'), `${org.slug}-export-${new Date().toISOString().slice(0, 10)}.json`);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Row title={t('export.title')} hint={t('export.hint')}>
      <button type="button" onClick={run} disabled={busy} className="v-btn v-btn-ghost disabled:opacity-50">
        <Icon name="download" size={16} /> {busy ? t('export.preparing') : t('export.download')}
      </button>
    </Row>
  );
}

/**
 * Making one's own workspace a company's or team's: the same cards, leads and
 * chips, with a name the team will see and people to invite. One way.
 */
function ConvertToTeam({ onDone, onError }: { onDone: (org: Org) => void; onError: (m: string) => void }) {
  const { t } = useTranslation('organizations');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      onDone(await authFetch<Org>('/orgs/current/convert', { method: 'POST', body: JSON.stringify({ name: name.trim() }) }));
    } catch (err) {
      onError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <Row title={t('convert.title')} hint={t('convert.hint')}>
      {open ? (
        <form onSubmit={run} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('convert.placeholder')}
            aria-label={t('convert.name')}
            autoComplete="organization"
            className="v-field sm:w-56"
          />
          <button type="submit" disabled={!name.trim() || busy} className="v-btn disabled:opacity-50">
            {busy ? t('convert.converting') : t('convert.confirm')}
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="v-btn v-btn-ghost">
          <Icon name="users" size={16} /> {t('convert.start')}
        </button>
      )}
    </Row>
  );
}

/** Whether everyone here must sign in with two-step verification, and who still has not set it up. */
function Security({ me, onDone, onError }: { me: Me | null; onDone: (m: string) => void; onError: (m: string) => void }) {
  const { t } = useTranslation('organizations');
  const [data, setData] = useState<OrgSecurity | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    orgSecurity.get().then(setData, (e) => onError((e as Error).message));
  }, [onError]);

  async function flip() {
    if (!data) return;
    setBusy(true);
    try {
      const next = await orgSecurity.set(!data.require2fa);
      setData(next);
      onDone(next.require2fa ? t('security.requiredOn') : t('security.requiredOff'));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="v-skeleton h-32 w-full rounded-[20px]" />;
  const mineOff = !me?.twoFactorEnabled;
  return (
    <div className="v-card px-5">
      <Row title={t('security.require')} hint={t('security.requireHint')}>
        <div className="flex items-start gap-3">
          <Toggle on={data.require2fa} onChange={flip} label={t('security.require')} disabled={busy || (!data.require2fa && mineOff)} />
          <p className="text-md leading-relaxed text-muted">{data.require2fa ? t('security.isOn') : t('security.isOff')}</p>
        </div>
        {!data.require2fa && mineOff && (
          <p className="mt-3 text-md text-muted">
            {t('security.yoursFirst')}{' '}
            <Link href="/account" className="font-medium text-accent hover:underline">
              {t('security.yoursLink')}
            </Link>
          </p>
        )}
      </Row>
      <Row title={t('security.without', { count: data.membersWithout.length })} hint={data.require2fa ? t('security.withoutHintOn') : t('security.withoutHintOff')}>
        {data.membersWithout.length === 0 ? (
          <p className="text-md text-muted">{t('security.everyone')}</p>
        ) : (
          <ul className="divide-y divide-line rounded-[18px] bg-elevated">
            {data.membersWithout.slice(0, 50).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-md">
                <span className="min-w-0 truncate text-ink">{m.name || m.email}</span>
                {m.name && <span className="hidden min-w-0 truncate text-sm text-muted sm:block">{m.email}</span>}
              </li>
            ))}
          </ul>
        )}
      </Row>
    </div>
  );
}

function PrivacyLink({ org, canEdit, onSave }: { org: Org; canEdit: boolean; onSave: SaveFn }) {
  const { t } = useTranslation('organizations');
  const stored = typeof org.settings?.privacyUrl === 'string' ? (org.settings.privacyUrl as string) : '';
  const [url, setUrl] = useState(stored);
  const [busy, setBusy] = useState(false);
  useEffect(() => setUrl(stored), [stored]);
  const value = url.trim();
  const valid = value === '' || /^https:\/\/\S+$/.test(value);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || value === stored) return;
        setBusy(true);
        await onSave({ settings: { privacyUrl: value || null } }, t('toasts.saved')).catch(() => {});
        setBusy(false);
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input
          type="url"
          dir="ltr"
          inputMode="url"
          className="v-field min-w-0 flex-1 rtl:text-right"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/privacy"
          disabled={!canEdit}
          aria-invalid={!valid}
          aria-label={t('general.privacy')}
        />
        {canEdit && (
          <button disabled={!valid || value === stored || busy} className="v-btn !h-[52px] shrink-0 disabled:opacity-50 sm:!h-12">
            {busy ? t('saving') : t('save')}
          </button>
        )}
      </div>
      {!valid && <p className="mt-1.5 text-base text-red-600 dark:text-red-400">{t('general.privacyInvalid')}</p>}
    </form>
  );
}

function Brand({ org, canEdit, onSave }: { org: Org; canEdit: boolean; onSave: SaveFn }) {
  const { t } = useTranslation('organizations');
  const initialAccent = typeof org.branding?.accent === 'string' ? (org.branding.accent as string) : '#2563eb';
  const initialLogo = typeof org.branding?.logo === 'string' ? (org.branding.logo as string) : '';
  const [accent, setAccent] = useState(initialAccent);
  const [logo, setLogo] = useState(initialLogo);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAccent(initialAccent);
    setLogo(initialLogo);
  }, [initialAccent, initialLogo]);

  const valid = /^#[0-9a-f]{6}$/i.test(accent);
  const dirty = accent.toLowerCase() !== initialAccent.toLowerCase() || logo !== initialLogo;
  const preview = { ...(org.branding ?? {}), accent: valid ? accent : initialAccent, logo };

  return (
    <div className="space-y-4">
      <div className="v-card px-5">
        <Row title={t('brand.logo')} hint={t('brand.logoHint')}>
          {canEdit ? (
            <ImageUpload value={logo} onChange={setLogo} shape="circle" />
          ) : (
            <OrgMark name={org.name} branding={org.branding} size={56} />
          )}
        </Row>

        <Row title={t('brand.colour')} hint={t('brand.colourHint')}>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => {
              const selected = accent.toLowerCase() === c;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setAccent(c)}
                  aria-label={c}
                  aria-pressed={selected}
                  className="flex h-11 w-11 items-center justify-center rounded-full disabled:cursor-not-allowed sm:h-10 sm:w-10"
                  style={{ boxShadow: selected ? `0 0 0 2px hsl(var(--v-surface)), 0 0 0 4px ${c}` : undefined }}
                >
                  <span className="h-8 w-8 rounded-full ring-1 ring-inset ring-black/10 sm:h-10 sm:w-10" style={{ background: c }} />
                </button>
              );
            })}
            <label className="flex h-11 items-center gap-2 rounded-full px-2.5 sm:h-10 bg-elevated">
              <input type="color" value={valid ? accent : '#2563eb'} onChange={(e) => setAccent(e.target.value)} disabled={!canEdit} className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={t('brand.custom')} />
              <input
                dir="ltr"
                value={accent}
                onChange={(e) => setAccent(e.target.value.trim())}
                disabled={!canEdit}
                className="w-[72px] bg-transparent font-mono text-sm text-ink outline-none"
                aria-label={t('brand.hex')}
              />
            </label>
          </div>
          {!valid && <p className="mt-2 text-base text-red-600 dark:text-red-400">{t('brand.invalid')}</p>}
        </Row>

        {canEdit && (
          <div className="flex justify-end gap-2 py-4">
            {dirty && (
              <button
                onClick={() => {
                  setAccent(initialAccent);
                  setLogo(initialLogo);
                }}
                className="v-btn v-btn-ghost"
              >
                {t('discard')}
              </button>
            )}
            <button
              disabled={!dirty || !valid || busy}
              onClick={async () => {
                setBusy(true);
                await onSave({ branding: { accent, logo: logo || null } }, t('toasts.brandSaved')).catch(() => {});
                setBusy(false);
              }}
              className="v-btn disabled:opacity-50"
            >
              {busy ? t('saving') : t('save')}
            </button>
          </div>
        )}
      </div>

      {/* Where the brand shows up, drawn from what is being edited. */}
      <div className="v-card p-5">
        <h2 className="text-lg font-medium text-ink">{t('brand.previewTitle')}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-sm text-muted">{t('brand.inSwitcher')}</p>
            <div className="flex items-center gap-2.5 rounded-[14px] bg-elevated px-3 py-2.5">
              <OrgMark name={org.name} branding={preview} size={22} />
              <span className="min-w-0 flex-1 truncate text-md font-medium text-ink">{org.name}</span>
              <Icon name="chevron-down" size={16} className="text-muted" />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm text-muted">{t('brand.inNewCards')}</p>
            <CardThumb tall card={{ theme: { accent: preview.accent } }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function formatSize(bytes: number, locale: Parameters<typeof formatNumber>[1]) {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${formatNumber(Math.max(1, Math.round(bytes / 1024)), locale)} KB`;
  return `${formatNumber(Math.round((bytes / (1024 * 1024)) * 10) / 10, locale)} MB`;
}

/** Images the whole workspace can reuse: logos, backgrounds, product shots. */
function Files({ canManage, onDone, onError }: { canManage: boolean; onDone: (m: string) => void; onError: (m: string) => void }) {
  const { t } = useTranslation('organizations');
  const { locale } = useLocale();
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    authFetch<Asset[]>('/orgs/assets')
      .then(setAssets)
      .catch((e) => {
        setAssets([]);
        onError((e as Error).message);
      });
  }, [onError]);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError(t('files.onlyImages'));
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImage(file);
      const created = await authFetch<Asset>('/orgs/assets', { method: 'POST', body: JSON.stringify({ name: file.name, url, mimeType: file.type, size: file.size }) });
      setAssets((a) => [created, ...(a ?? [])]);
      onDone(t('toasts.uploaded'));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  const copy = (a: Asset) =>
    navigator.clipboard
      ?.writeText(a.url)
      .then(() => onDone(t('toasts.linkCopied')))
      .catch(() => {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-lg text-md leading-relaxed text-muted">{t('files.intro')}</p>
        {canManage && (
          <>
            <button onClick={() => fileRef.current?.click()} disabled={uploading} className="v-btn shrink-0 disabled:opacity-60">
              <Icon name={uploading ? 'loader' : 'upload'} size={16} className={uploading ? 'animate-spin' : undefined} />
              {uploading ? t('files.uploading') : t('files.upload')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </>
        )}
      </div>

      {assets === null ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="v-skeleton aspect-[4/3] rounded-[20px]" />
          ))}
        </div>
      ) : assets.length === 0 ? (
        <div className="v-card px-6 py-12 text-center">
          <p className="text-lg font-medium text-ink">{t('files.emptyTitle')}</p>
          <p className="mx-auto mt-1 max-w-sm text-md leading-relaxed text-muted">{t('files.emptyBody')}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {assets.map((a) => (
            <li key={a.id} className="v-card overflow-hidden">
              <a href={a.url} target="_blank" rel="noreferrer" className="block aspect-[4/3] overflow-hidden bg-elevated">
                {(a.mimeType ?? '').startsWith('image/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt={a.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center text-muted">
                    <Icon name="file-text" size={24} />
                  </span>
                )}
              </a>
              <div className="flex items-start gap-1 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-md font-medium text-ink" title={a.name}>
                    {a.name}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {formatSize(a.size, locale)} · {formatDate(a.createdAt, locale, { day: 'numeric', month: 'short' })}
                  </p>
                </div>
                <ActionMenu
                  label={t('more')}
                  items={[
                    { key: 'copy', label: t('files.copyLink'), icon: 'copy', onSelect: () => copy(a) },
                    { key: 'open', label: t('files.open'), icon: 'external-link', externalHref: a.url },
                    ...(canManage ? [{ key: 'delete', label: t('files.delete'), icon: 'trash', danger: true, separated: true, onSelect: () => setDeleting(a) }] : []),
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('files.deleteTitle')}
        body={
          <>
            <span className="text-ink">{deleting?.name}</span>
            <p className="mt-1.5">{t('files.deleteBody')}</p>
          </>
        }
        confirmLabel={t('files.delete')}
        busyLabel={t('files.deleting')}
        cancelLabel={t('cancel')}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          await authFetch(`/orgs/assets/${deleting.id}`, { method: 'DELETE' });
          setAssets((list) => (list ?? []).filter((x) => x.id !== deleting.id));
          setDeleting(null);
          onDone(t('toasts.deleted'));
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

// Only for the roles that include it (lib/permissions canOpen).
export default gated(WorkspaceSettingsPage, '/workspace', (t) => t('items.settings'));
