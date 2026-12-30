import { apiErrorText } from '@/web/apiErrors';
import { Platform } from 'react-native';
import i18next from 'i18next';
import { API_BASE } from './config';
import { sendForm } from './send-form';
import { secrets } from './storage';
import { reached, whole } from './whole';

/** The same names the website keeps its session under, so a page opened in the app shares it. */
export const KEYS = { token: 'vertex_token', refresh: 'vertex_refresh', org: 'vertex_org_id' } as const;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface TwoStepChallenge {
  mfaRequired: true;
  mfaToken: string;
}

/** A refused request: said in the reader's language, with the server's own words (`said`) for code that reacts to them. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly said: string = message,
  ) {
    super(message);
  }
}

let session: { token: string | null; refresh: string | null; org: string | null } | null = null;
const listeners = new Set<() => void>();

/** Told when the session ends (signed out, or renewal refused): the app goes back to sign-in. */
export function onSignedOut(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function current() {
  if (!session) {
    const [token, refresh, org] = await Promise.all([secrets.get(KEYS.token), secrets.get(KEYS.refresh), secrets.get(KEYS.org)]);
    session = { token, refresh, org };
  }
  return session;
}

export async function saveTokens(t: AuthTokens) {
  const s = await current();
  s.token = t.accessToken;
  s.refresh = t.refreshToken;
  await Promise.all([secrets.set(KEYS.token, t.accessToken), secrets.set(KEYS.refresh, t.refreshToken)]);
}

export async function hasSession(): Promise<boolean> {
  return !!(await current()).token;
}

export async function sessionTokens() {
  return current();
}

export async function setActiveOrg(orgId: string | null) {
  const s = await current();
  s.org = orgId;
  await secrets.set(KEYS.org, orgId);
}

export async function activeOrg(): Promise<string | null> {
  return (await current()).org;
}

async function clearSession() {
  session = { token: null, refresh: null, org: null };
  await Promise.all([secrets.set(KEYS.token, null), secrets.set(KEYS.refresh, null), secrets.set(KEYS.org, null)]);
}

/**
 * Which app is asking, so the device list in Settings can name it ("Vertex
 * app on iPhone"). A browser sets its own, so the web build leaves it be.
 */
const USER_AGENT =
  Platform.OS === 'ios'
    ? `VertexConnectApp/1.0 (${Platform.isPad ? 'iPad' : 'iPhone'}; iOS ${Platform.Version}; Mobile)`
    : Platform.OS === 'android'
      ? `VertexConnectApp/1.0 (Linux; Android ${Platform.Version}; Mobile)`
      : null;

export type Init = RequestInit & { json?: unknown; /** Another workspace than the open one (a change made there while offline). */ orgId?: string | null };

/** No answer at all (no connection, the server unreachable): status 0, in the reader's language. */
export const unreachable = () => new ApiError(i18next.t('common.offline'), 0);

async function send(path: string, init: Init = {}, token: string | null, org: string | null) {
  const { json, orgId, ...rest } = init;
  if (orgId !== undefined) org = orgId;
  const isForm = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  const url = `${API_BASE}${path}`;
  const headers = {
    Accept: 'application/json',
    ...(json !== undefined || (rest.body && !isForm) ? { 'Content-Type': 'application/json' } : {}),
    ...(USER_AGENT ? { 'User-Agent': USER_AGENT } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(org ? { 'x-organization-id': org } : {}),
    ...((rest.headers as Record<string, string>) ?? {}),
  };
  if (isForm && Platform.OS !== 'web') return sendForm(url, { method: rest.method, headers, body: rest.body as FormData });
  return fetch(url, { ...rest, body: json !== undefined ? JSON.stringify(json) : rest.body, headers });
}

/** The API's own answer; anything short of one is no connection. */
async function reach(...to: Parameters<typeof send>): Promise<Response> {
  const res = await reached(() => send(...to)).catch(() => null);
  if (!res) throw unreachable();
  return res as Response;
}

/** What the server refused, in the reader's language, by the website's own list (src/web/apiErrors.ts). */
function inWords(body: { code?: string; errors?: unknown; resource?: string; limit?: number; plan?: string }, said: string): string {
  if (body.code === 'plan-limit') {
    const what = body.resource === 'members' || body.resource === 'nfcTags' ? body.resource : body.limit === 1 ? 'oneCard' : 'cards';
    return i18next.t(`common:planLimit.${what}`, { plan: i18next.t(`common:planLimit.plans.${body.plan}`, { defaultValue: body.plan ?? '' }), limit: body.limit ?? '' });
  }
  const fields = Array.isArray(body.errors) ? body.errors.map((e: { message?: string }) => e?.message).filter((m): m is string => !!m) : [];
  return apiErrorText(said, fields, i18next.language === 'ar' ? 'ar' : 'en');
}

async function read<T>(got: Response, again?: () => Promise<Response>): Promise<T> {
  const answer = await whole(got, again);
  // Asked for again and still nothing: as good as no connection, so what was kept is shown.
  if (!answer) throw unreachable();
  const { res, text } = answer;
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const body = (data && typeof data === 'object' ? data : {}) as { message?: unknown; code?: string; errors?: unknown; resource?: string; limit?: number; plan?: string };
    const said = Array.isArray(body.message) ? body.message.join(', ') : typeof body.message === 'string' ? body.message : `Request failed (${res.status})`;
    throw new ApiError(inWords(body, said), res.status, body.code, said);
  }
  return data as T;
}

let renewing: Promise<boolean> | null = null;

/**
 * Trades the refresh token for a fresh pair; requests that fail together share
 * one renewal. False when the server refused it: this sign-in is over. With no
 * answer it throws, and the sign-in stands.
 */
export function renewSession(): Promise<boolean> {
  renewing ??= (async () => {
    const s = await current();
    if (!s.refresh) return false;
    const res = await reach('/auth/refresh', { method: 'POST', json: { refreshToken: s.refresh } }, null, null);
    // Restarting, or too busy to say: not a refusal.
    if (res.status >= 500 || res.status === 429) throw unreachable();
    if (!res.ok) return false;
    await saveTokens((await res.json()) as AuthTokens);
    return true;
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

let changed = 0;
const changing = new Set<Promise<unknown>>();
/** Goes up when a change is sent and again when it is answered: an answer read across one may be from before it. */
export const changes = () => changed;
/** Once the changes now on their way have been answered (or have taken too long to wait for). */
export const changesDone = () => Promise.race([Promise.allSettled([...changing]), new Promise((r) => setTimeout(r, 5000))]);

/**
 * A request as the signed-in person, in the open workspace. An expired token
 * is renewed once; a session that cannot be renewed is ended.
 */
export function api<T = unknown>(path: string, init: Init = {}): Promise<T> {
  const run = ask<T>(path, init);
  if (!init.method || init.method === 'GET') return run;
  changed++;
  changing.add(run);
  const done = () => {
    changed++;
    changing.delete(run);
  };
  run.then(done, done);
  return run;
}

async function ask<T>(path: string, init: Init): Promise<T> {
  const s = await current();
  const attempt = (token: string | null, org: string | null) => reach(path, init, token, org);
  let res = await attempt(s.token, s.org);
  if (res.status === 401 && s.refresh) {
    if (await renewSession()) {
      const again = await current();
      res = await attempt(again.token, again.org);
    }
    if (res.status === 401) {
      await clearSession();
      listeners.forEach((fn) => fn());
    }
  }
  const reads = !init.method || init.method === 'GET';
  return read<T>(res, reads ? () => current().then((now) => attempt(now.token, now.org)) : undefined);
}

/** A request nobody needs to be signed in for. */
export async function publicApi<T = unknown>(path: string, init: Init = {}): Promise<T> {
  return read<T>(await reach(path, init, null, null));
}

// ---- Signing in and out ----

export async function login(email: string, password: string): Promise<TwoStepChallenge | null> {
  const data = await publicApi<AuthTokens | TwoStepChallenge>('/auth/login', { method: 'POST', json: { email: email.trim(), password } });
  if ('mfaRequired' in data) return data;
  await saveTokens(data);
  await setActiveOrg(null);
  return null;
}

/** A new account, signed in to at once: on one's own, or for a company or team, which then needs its name. */
/** The ways to sign in besides a password that this server has been given. */
export const signInWays = () => publicApi<{ google: string | null; apple: boolean }>('/auth/providers');

export async function register(input: { kind: 'personal' | 'team'; email: string; password: string; name: string; organizationName: string }) {
  const { kind, email, password, name, organizationName } = input;
  const data = await publicApi<AuthTokens>('/auth/register', {
    method: 'POST',
    json: { kind, email: email.trim(), password, name: name.trim(), ...(kind === 'team' ? { organizationName: organizationName.trim() } : {}) },
  });
  await saveTokens(data);
  await setActiveOrg(null);
}

/** Sign in with Apple (iOS): Apple's token, the nonce it was asked for, and the name Apple shares the first time. */
export async function appleLogin(identityToken: string, nonce: string, name?: string): Promise<TwoStepChallenge | null> {
  const data = await publicApi<AuthTokens | TwoStepChallenge>('/auth/apple', { method: 'POST', json: { identityToken, nonce, ...(name ? { name } : {}) } });
  if ('mfaRequired' in data) return data;
  await saveTokens(data);
  await setActiveOrg(null);
  return null;
}

/** The website's one-time code (signed in there by any method), with this app's PKCE verifier. */
export async function redeemWebSignIn(code: string, verifier: string) {
  const data = await publicApi<AuthTokens>('/auth/app-handoff/redeem', { method: 'POST', json: { code, verifier } });
  await saveTokens(data);
  await setActiveOrg(null);
}

export async function completeTwoStep(mfaToken: string, code: string) {
  const data = await publicApi<AuthTokens>('/auth/login/2fa', { method: 'POST', json: { mfaToken, code: code.trim() } });
  await saveTokens(data);
  await setActiveOrg(null);
}

/** Ends the session on the server too, so the refresh token left behind renews nothing. */
export async function logout() {
  const s = await current();
  if (s.refresh) await publicApi('/auth/logout', { method: 'POST', json: { refreshToken: s.refresh } }).catch(() => undefined);
  await clearSession();
  listeners.forEach((fn) => fn());
}
