// Copied from apps/web/lib/integrations.ts by scripts/sync-web.mjs: change it there.
/**
 * What the integrations pages of the website and the app both go by: the events
 * worth offering, how an app stands, what an automation can look at, and a
 * key's levels.
 */

/**
 * The events the product actually sends, grouped the way people think of them.
 * The API's catalogue also lists a few that nothing emits yet; they are left
 * out of the pickers so no one subscribes to silence.
 */
export const EVENT_GROUPS: { key: 'leads' | 'cards' | 'nfc' | 'team'; events: string[] }[] = [
  { key: 'leads', events: ['lead.created', 'lead.updated', 'meeting.requested', 'quote.requested'] },
  { key: 'cards', events: ['card.viewed', 'contact.saved'] },
  { key: 'nfc', events: ['nfc.tapped'] },
  { key: 'team', events: ['member.added'] },
];
export const LIVE_EVENTS = EVENT_GROUPS.flatMap((g) => g.events);

export interface Connection {
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR' | 'SYNCING' | 'REQUIRES_REAUTH';
  account: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
}
export interface Provider {
  key: string;
  name: string;
  category: string;
  description: string;
  status: 'available' | 'coming_soon';
  scopes: string[];
  popular?: boolean;
  connection: Connection | null;
  supportsOAuth?: boolean;
  oauthAppConfigured?: boolean;
  crmSyncable?: boolean;
}

export type AppState = 'connected' | 'attention' | 'ready' | 'ownApp' | 'soon';
/** What is connected first, then what can be. */
export const RANK: Record<AppState, number> = { connected: 0, attention: 1, ready: 2, ownApp: 3, soon: 4 };

export function stateOf(p: Provider): AppState {
  const s = p.connection?.status;
  if (s === 'CONNECTED' || s === 'SYNCING') return 'connected';
  if (s === 'ERROR' || s === 'REQUIRES_REAUTH') return 'attention';
  if (p.status === 'available') return 'ready';
  if (p.supportsOAuth) return 'ownApp';
  return 'soon';
}

/** Each app's own colour, behind its initial. */
export const BRAND: Record<string, string> = {
  hubspot: '#ff7a59', salesforce: '#00a1e0', zoho_crm: '#e42527', pipedrive: '#017737', dynamics: '#0b53ce',
  mailchimp: '#ffe01b', brevo: '#0b996e', klaviyo: '#232426', activecampaign: '#356ae6',
  slack: '#4a154b', ms_teams: '#5059c9', whatsapp_business: '#25d366', telegram: '#26a5e4',
  google_calendar: '#4285f4', outlook_calendar: '#0078d4', calendly: '#006bff',
  google_workspace: '#4285f4', microsoft_365: '#d83b01', notion: '#191919', trello: '#0079bf', asana: '#f06a6a', clickup: '#7b68ee',
  google_drive: '#1fa463', onedrive: '#0364b8', dropbox: '#0061ff',
  zapier: '#ff4f00', make: '#6d00cc', n8n: '#ea4b71',
  google_analytics: '#e37400', google_tag_manager: '#246fdb', meta_pixel: '#0866ff', linkedin_insight: '#0a66c2',
};

/** Tools that already take our webhooks, and the one an automation can post to. */
export const VIA_WEBHOOK = new Set(['make', 'n8n']);
export const VIA_AUTOMATION: Record<string, string> = { slack: 'new-lead-slack' };

/** Apps that post to a chat or a channel (ChannelsService in the API), set up here rather than through OAuth. */
export const CHANNEL_APPS = new Set(['telegram', 'ms_teams']);

/** Email-marketing tools connected with a key (AudienceService in the API): leads go to one of their lists. */
export const AUDIENCE_APPS = new Set(['brevo', 'activecampaign', 'klaviyo']);

/** Where each tool shows the key, for the steps. */
export const KEY_PAGE: Record<string, string> = {
  brevo: 'https://app.brevo.com/settings/keys/api',
  activecampaign: 'https://www.activecampaign.com/login',
  klaviyo: 'https://www.klaviyo.com/settings/account/api-keys',
};

export type Operator = 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'exists' | 'not_exists' | 'gt' | 'lt';
export type ActionType = 'notify' | 'task' | 'webhook';
export interface Condition {
  field: string;
  operator: Operator | string;
  value?: unknown;
}
export interface Action {
  type: ActionType | string;
  config: Record<string, unknown>;
}
/** An automation being written, new or changed. */
export interface AutomationDraft {
  id?: string;
  name: string;
  trigger: string;
  matchType: 'ALL' | 'ANY';
  conditions: Condition[];
  actions: Action[];
}

export const OPERATORS: Operator[] = ['equals', 'not_equals', 'contains', 'not_contains', 'exists', 'not_exists', 'gt', 'lt'];
export const ACTIONS: ActionType[] = ['notify', 'task', 'webhook'];

/** The fields an event's data carries, for the condition picker. */
export function fieldsFor(trigger: string): string[] {
  if (trigger === 'lead.updated') return ['name', 'temperature', 'value', 'stageChanged'];
  if (trigger.startsWith('lead.') || trigger === 'meeting.requested' || trigger === 'quote.requested')
    return ['name', 'email', 'phone', 'company', 'source', 'intent', 'temperature', 'cardSlug'];
  if (trigger === 'card.viewed' || trigger === 'contact.saved') return ['slug'];
  if (trigger === 'nfc.tapped') return ['tagUid', 'cardSlug'];
  if (trigger === 'member.added') return ['email', 'role'];
  return [];
}

/** Template webhook URLs are placeholders; the owner types their own. */
export const isPlaceholderUrl = (u: unknown) => typeof u === 'string' && /X{4}|example\.com/.test(u);

/** Where an automation or a webhook may send to. */
export const isHookUrl = (u: string) => /^https:\/\/|^http:\/\/localhost/.test(u.trim());

/** How far a key reaches into one kind of thing. */
export type Level = 'none' | 'read' | 'write';
export const KEY_ORDER = ['cards', 'crm', 'analytics', 'nfc', 'qr', 'integration'];
export const KEY_DAYS = [0, 30, 90, 365];

/** "cards:read" and "cards:write" as one row per resource, with the levels it offers. */
export function resourcesOf(scopes: string[]): { key: string; levels: Level[] }[] {
  const map = new Map<string, Set<string>>();
  for (const s of scopes) {
    const [res, lvl] = s.split(':');
    if (!map.has(res)) map.set(res, new Set());
    map.get(res!)!.add(lvl!);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (KEY_ORDER.indexOf(a) + 1 || 99) - (KEY_ORDER.indexOf(b) + 1 || 99))
    .map(([key, lv]) => ({ key, levels: ['none', ...(lv.has('read') ? ['read'] : []), ...(lv.has('write') ? ['write'] : [])] as Level[] }));
}

/** A key's scopes as a level per resource: write implies read. */
export function levelsOf(scopes: string[]): Record<string, Level> {
  const out: Record<string, Level> = {};
  for (const s of scopes) {
    const [res, lvl] = s.split(':');
    if (lvl === 'write') out[res] = 'write';
    else if (lvl === 'read' && out[res] !== 'write') out[res] = 'read';
  }
  return out;
}

/** The scopes a choice of levels asks for, of those there are. */
export const scopesOf = (levels: Record<string, Level>, all: string[]): string[] =>
  Object.entries(levels)
    .flatMap(([res, lvl]) => (lvl === 'write' ? [`${res}:read`, `${res}:write`] : lvl === 'read' ? [`${res}:read`] : []))
    .filter((s) => all.includes(s));

/** The events a Zap can start from (apps/api/src/integrations/zapier/zapier.service.ts). */
export const ZAP_EVENTS = ['lead.created', 'meeting.requested', 'quote.requested', 'contact.saved', 'card.viewed', 'nfc.tapped'] as const;

/** Zapier's own hook addresses only. */
export function isZapierHook(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' && /(^|\.)zapier\.com$/i.test(u.hostname);
  } catch {
    return false;
  }
}
