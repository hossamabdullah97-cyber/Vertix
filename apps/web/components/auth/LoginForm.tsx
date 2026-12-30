'use client';

import { useCallback, useEffect, useState } from 'react';
import { readyCard, useReadyCard, type FirstCard } from '@/lib/first-card';
import { triedCard } from '@/lib/try-card';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { login, register, safeNext, type TwoStepChallenge } from '@/lib/client';
import { CARD_COLORS } from '@/lib/covers';
import { AuthShell } from './AuthShell';
import { Icon } from '@/components/Icon';
import { GoogleButton } from './GoogleButton';
import { TwoStepForm } from './TwoStepForm';
import { Field, FormMessage, PasswordInput, SubmitButton, authErrorText, emailProps } from './fields';
import { problemOf, useChecks } from '@/lib/validate';

type Mode = 'login' | 'register';

/** Where someone lands: on the card they made a moment ago, to have it saved, else on their home page. */
const home = () => (readyCard() ? '/cards?new=1' : '/dashboard');

/**
 * Sign in and sign up, one page with two sides. The side comes from the
 * address (?mode=register) so the landing page's buttons open the right one,
 * and switching sides keeps what was already typed.
 */
export function LoginForm({ initialMode, next, expired, initialKind = null }: { initialMode: Mode; next: string | null; expired: boolean; initialKind?: 'personal' | 'team' | null }) {
  const { t } = useTranslation('auth');
  const { locale } = useLocale();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  // The name on the card they tried on the home page, read once the page is in the browser.
  useEffect(() => {
    const had = triedCard();
    if (had?.name) setName((n) => n || had.name);
  }, []);
  const [org, setOrg] = useState('');
  // A card made before there was an account: this is what saves it, and it says whose it is.
  const card = useReadyCard();
  useEffect(() => {
    if (!card) return;
    setName(card.fullName.trim());
    setOrg((v) => v || card.company.trim());
    setEmail((v) => v || (card.apps.EMAIL ?? '').trim());
  }, [card]);
  // Who the account is for: decides whether there is a company to name.
  // A pricing page's button can say which (?kind=personal).
  const [kind, setKind] = useState<'personal' | 'team'>(initialKind ?? 'personal');
  const [error, setError] = useState<{ text: string; taken?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<TwoStepChallenge | null>(null);

  const isLogin = mode === 'login';
  const keeping = !isLogin && !!card;
  const checks = useChecks({
    name: isLogin ? null : problemOf(name, { required: true }),
    org: isLogin || kind !== 'team' ? null : problemOf(org, { required: true }),
    email: problemOf(email, { required: true, kind: 'email' }),
    password: problemOf(password, { required: true, min: isLogin ? undefined : 8 }),
  });
  const say = (key: Parameters<typeof checks.shown>[0]) => {
    const p = checks.shown(key);
    return p ? t(`common:validation.${p}`, { min: 8 }) : null;
  };

  function switchTo(m: Mode) {
    setMode(m);
    setError(null);
    checks.reset();
    const q = new URLSearchParams(window.location.search);
    if (m === 'register') q.set('mode', 'register');
    else q.delete('mode');
    q.delete('expired');
    window.history.replaceState(null, '', `/login${q.toString() ? `?${q}` : ''}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!checks.check()) return;
    setBusy(true);
    try {
      if (mode === 'login') {
        const pending = await login(email, password);
        if (pending) {
          setChallenge(pending);
          setBusy(false);
          return;
        }
        window.location.href = safeNext(next) ?? home();
      } else {
        await register({ email, password, name, kind, organizationName: org });
        // Straight to making the card: it is what the account is for.
        window.location.href = safeNext(next) ?? '/cards?new=1';
      }
    } catch (err) {
      setError({ text: authErrorText(err, t, mode, locale), taken: (err as { status?: number }).status === 409 });
      setBusy(false);
    }
  }

  const goOn = useCallback(() => {
    window.location.href = safeNext(next) ?? home();
  }, [next]);
  const afterGoogle = useCallback((pending: TwoStepChallenge | null) => (pending ? setChallenge(pending) : goOn()), [goOn]);

  if (challenge) {
    return (
      <TwoStepForm
        mfaToken={challenge.mfaToken}
        onDone={goOn}
        onCancel={() => {
          setChallenge(null);
          setPassword('');
        }}
      />
    );
  }

  return (
    <AuthShell title={t(keeping ? 'keep.title' : isLogin ? 'login.title' : 'register.title')} subtitle={t(keeping ? 'keep.subtitle' : isLogin ? 'login.subtitle' : 'register.subtitle')} card={keeping ? card : null}>
      <GoogleButton mode={mode} onDone={afterGoogle} />
      <form onSubmit={submit} noValidate className="space-y-5">
        {isLogin && expired && !error && <FormMessage tone="info">{t('login.expired')}</FormMessage>}
        {error && (
          <FormMessage tone="danger">
            {error.text}
            {error.taken && (
              <>
                {' '}
                <button type="button" onClick={() => switchTo('login')} className="font-medium underline underline-offset-2">
                  {t('errors.signInInstead')}
                </button>
              </>
            )}
          </FormMessage>
        )}

        {!isLogin && (
          <>
            {keeping ? (
              <MadeCard card={card} />
            ) : (
              <Field label={t('register.name')} error={say('name')}>
                {(p) => <input {...p} {...checks.bind('name')} className="v-field" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('register.namePlaceholder')} autoComplete="name" />}
              </Field>
            )}
            {kind === 'team' && (
              <Field label={t('register.organization')} hint={t('register.organizationHint')} error={say('org')}>
                {(p) => <input {...p} {...checks.bind('org')} className="v-field" value={org} onChange={(e) => setOrg(e.target.value)} placeholder={t('register.organizationPlaceholder')} autoComplete="organization" />}
              </Field>
            )}
            {/* Most people sign up for themselves; a company says so here. */}
            <button
              type="button"
              onClick={() => setKind(kind === 'team' ? 'personal' : 'team')}
              className="-mt-2 inline-flex items-center gap-1.5 text-base font-medium text-accent hover:underline"
              data-testid="register-kind"
            >
              <Icon name={kind === 'team' ? 'user' : 'users'} size={16} />
              {t(kind === 'team' ? 'register.personalSwitch' : 'register.teamSwitch')}
            </button>
          </>
        )}

        <Field label={t('login.email')} error={say('email')}>
          {(p) => (
            <input
              {...p}
              {...checks.bind('email')}
              {...emailProps(isLogin ? 'username' : 'email')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('login.emailPlaceholder')}
              autoFocus={isLogin}
            />
          )}
        </Field>

        <Field
          label={t('login.password')}
          hint={isLogin ? undefined : t('register.passwordHint')}
          error={say('password')}
          aside={
            isLogin ? (
              <Link href="/forgot-password" className="v-hit text-base font-medium text-accent hover:underline">
                {t('login.forgot')}
              </Link>
            ) : undefined
          }
        >
          {(p) => <PasswordInput {...p} {...checks.bind('password')} value={password} onChange={setPassword} autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={isLogin ? undefined : 8} />}
        </Field>

        <SubmitButton
          busy={busy}
          label={t(keeping ? 'keep.submit' : isLogin ? 'login.submit' : 'register.submit')}
          busyLabel={t(keeping ? 'keep.submitting' : isLogin ? 'login.submitting' : 'register.submitting')}
        />
        {isLogin && (
          <Link
            href={`/sso${next || email ? `?${new URLSearchParams({ ...(next ? { next } : {}), ...(email.trim() ? { email: email.trim() } : {}) })}` : ''}`}
            className="v-btn v-btn-ghost w-full !h-11 sm:!h-10"
          >
            <Icon name="briefcase" size={17} />
            {t('sso.link')}
          </Link>
        )}
        {!isLogin && (
          <p className="text-base leading-relaxed text-muted">
            {t('register.agreePrefix')}{' '}
            <Link href="/legal/terms" target="_blank" className="underline underline-offset-2 hover:text-ink">
              {t('register.terms')}
            </Link>{' '}
            {/* "and the " in English, a joined "و" in Arabic: the space lives in the string. */}
            {t('register.and')}
            <Link href="/legal/privacy" target="_blank" className="underline underline-offset-2 hover:text-ink">
              {t('register.privacy')}
            </Link>
            {t('register.agreeSuffix')}
          </p>
        )}
      </form>

      <p className="mt-8 border-t border-line pt-6 text-center text-md text-muted">
        {isLogin ? t('login.switchPrompt') : t('register.switchPrompt')}{' '}
        <button type="button" onClick={() => switchTo(isLogin ? 'register' : 'login')} className="v-hit font-medium text-accent hover:underline">
          {isLogin ? t('login.switchAction') : t('register.switchAction')}
        </button>
      </p>
    </AuthShell>
  );
}

/** The card about to be saved: its face, whose it is, and a way back to it. */
function MadeCard({ card }: { card: FirstCard }) {
  const { t } = useTranslation('auth');
  const accent = card.accent ?? CARD_COLORS[4];
  const picture = card.avatar || card.cover.coverImage;
  return (
    <div className="flex items-center gap-3 rounded-[16px] bg-elevated p-3" data-testid="made-card">
      <span className="h-14 w-14 shrink-0 rounded-[13px] bg-cover bg-center" style={{ backgroundColor: accent, ...(picture ? { backgroundImage: `url(${JSON.stringify(picture)})` } : {}) }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-md font-semibold text-ink">{card.fullName.trim()}</span>
        <span className="block truncate text-sm text-muted">{[card.title.trim(), card.company.trim()].filter(Boolean).join(' · ')}</span>
      </span>
      <Link href="/start" className="v-hit px-1 text-base font-medium text-accent hover:underline">
        {t('keep.change')}
      </Link>
    </div>
  );
}
