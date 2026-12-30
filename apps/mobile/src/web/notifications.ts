// Copied from apps/web/lib/notifications.ts by scripts/sync-web.mjs: change it there.
import type { TFunction } from 'i18next';
import type { Locale } from './i18n/config';

/** "Thu 1 Oct, 10:30" in the zone the meeting was booked in (or this device's). */
function meetingWhen(iso: string, timeZone: string, locale: Locale): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' };
  const tag = locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(tag, { ...opts, timeZone: timeZone || undefined }).format(at);
  } catch {
    return new Intl.DateTimeFormat(tag, opts).format(at);
  }
}

export interface Notif {
  id: string;
  type: string;
  category: string;
  priority: string;
  title: string;
  body: string | null;
  metadata: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
  orgId?: string | null;
  actor: { name: string | null; email: string; avatarUrl?: string | null } | null;
}

/** The categories the product actually sends, in the order people see them. */
export const CATEGORIES = ['CRM', 'CARD', 'ORGANIZATION', 'SECURITY', 'SYSTEM'] as const;

/** What a person can turn on and off: the categories, a card's activity in two (a card opened is a lot to be told). */
export const PREFS = ['CRM', 'CARD_ACTIONS', 'CARD_OPENED', 'ORGANIZATION', 'SECURITY', 'SYSTEM'] as const;
export type Pref = (typeof PREFS)[number];
/** On unless turned off, but for this one (the same as the API's NotificationsService). */
export const prefDefault = (p: Pref): boolean => p !== 'CARD_OPENED';

export const CATEGORY_ICON: Record<string, string> = {
  CRM: 'inbox',
  CARD: 'card',
  CARD_ACTIONS: 'card',
  CARD_OPENED: 'eye',
  ORGANIZATION: 'users',
  SECURITY: 'shield',
  SYSTEM: 'sparkle',
  BILLING: 'chart-bar',
};

/** How loud the icon is: a failure or a change to your access stands out. */
export function toneOf(n: Notif): 'accent' | 'danger' | 'warning' | 'neutral' {
  if (n.type.endsWith('.failed')) return 'danger';
  if (n.type === 'member.suspended') return 'warning';
  if (n.type.startsWith('goal.')) return 'accent';
  if (n.category === 'CRM' || n.type === 'card.saved' || n.type === 'card.clicked') return 'accent';
  return 'neutral';
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
/** Unicode isolates keep a name in the other script in its place. */
const iso = (v: string) => `\u2068${v}\u2069`;

/**
 * The title and body in the reader's language. The server stores English text
 * for every notification; for the types we know, the metadata is enough to say
 * it again properly. Anything else, and text people wrote themselves (an
 * automation's own message), is shown as stored.
 */
export function describe(n: Notif, t: TFunction, locale: Locale = 'en'): { title: string; body: string } {
  const m = n.metadata ?? {};
  const actor = n.actor?.name || n.actor?.email || '';
  const by = (key: string, values: Record<string, string> = {}) =>
    actor ? t(`notifications:types.${key}By`, { ...values, actor: iso(actor) }) : t(`notifications:types.${key}`, values);
  const role = (r: unknown) => (str(r) ? t(`teams:roles.${str(r)}.name`, { defaultValue: str(r) }) : '');
  const event = (e: unknown) => t(`integrations:events.${str(e)}`, { defaultValue: str(e) });

  switch (n.type) {
    case 'lead.captured': {
      const title = t(`notifications:types.lead.${str(m.intent) || 'CONTACT'}`, { defaultValue: n.title });
      // A meeting request says when, in the zone it was booked in.
      const when = str(m.meetingAt) ? meetingWhen(str(m.meetingAt), str(m.timezone), locale) : '';
      return { title, body: [n.body ?? '', when].filter(Boolean).join(' · ') };
    }
    case 'lead.follow_up': {
      const name = str(m.name);
      const hours = typeof m.waitingHours === 'number' ? m.waitingHours : 24;
      const days = Math.max(1, Math.round(hours / 24));
      return {
        title: name ? t('notifications:types.followUp', { name: iso(name) }) : t('notifications:types.followUpNoName'),
        body: [str(m.company), t('notifications:types.followUpBody', { count: days })].filter(Boolean).join(' · '),
      };
    }
    case 'leads.waiting':
      return { title: t('notifications:types.leadsWaiting', { count: typeof m.count === 'number' ? m.count : 1 }), body: t('notifications:types.leadsWaitingBody') };
    case 'lead.follow_up_due': {
      const name = str(m.name);
      return {
        title: name ? t('notifications:types.followUpDue', { name: iso(name) }) : t('notifications:types.followUpDueNoName'),
        body: [str(m.company), t('notifications:types.followUpDueBody')].filter(Boolean).join(' · '),
      };
    }
    case 'lead.returned': {
      const name = str(m.name);
      return {
        title: name ? t('notifications:types.returned', { name: iso(name) }) : t('notifications:types.returnedNoName'),
        body: [str(m.company), t('notifications:types.returnedBody')].filter(Boolean).join(' · '),
      };
    }
    case 'lead.mentioned':
      return {
        title: t('notifications:types.mentioned', { actor: iso(actor || '—'), lead: iso(str(m.leadName) || t('notifications:types.aLead')) }),
        body: n.body ?? '',
      };
    case 'lead.imported':
      return {
        title: t(actor ? 'notifications:types.leadsImportedBy' : 'notifications:types.leadsImported', { count: typeof m.count === 'number' ? m.count : 0, actor: iso(actor) }),
        body: '',
      };
    case 'automation.failed':
      return { title: t('notifications:types.automationFailed'), body: t('notifications:types.automationFailedBody', { event: event(m.event) }) };
    case 'webhook.failed':
      return { title: t('notifications:types.webhookFailed'), body: t('notifications:types.webhookFailedBody', { event: event(m.event) }) };
    case 'integration.failed': {
      const names: Record<string, string> = { telegram: 'Telegram', ms_teams: 'Microsoft Teams', brevo: 'Brevo', activecampaign: 'ActiveCampaign', klaviyo: 'Klaviyo' };
      const name = names[str(m.provider)] ?? str(m.provider);
      return { title: t('notifications:types.integrationFailed', { name: iso(name) }), body: t('notifications:types.integrationFailedBody') };
    }
    case 'member.invited': {
      const org = iso(str(m.orgName));
      const inviter = str(m.inviter);
      return {
        title: inviter ? t('notifications:types.invitedBy', { actor: iso(inviter), org }) : t('notifications:types.invited', { org }),
        body: role(m.role) ? t('notifications:types.invitedBody', { role: role(m.role) }) : '',
      };
    }
    case 'member.joined':
      return { title: t('notifications:types.memberJoined', { name: iso(n.body ?? '') }), body: role(m.role) ? t('notifications:types.memberJoinedBody', { role: role(m.role) }) : '' };
    case 'member.declined':
      return { title: t('notifications:types.memberDeclined', { name: iso(n.body ?? '') }), body: '' };
    case 'card.moved_in':
      return {
        title: t('notifications:types.cardMovedIn', { actor: iso(actor || '—'), name: iso(n.body ?? '') }),
        body: str(m.from) ? t('notifications:types.cardMovedInBody', { count: typeof m.leads === 'number' ? m.leads : 0, from: iso(str(m.from)) }) : '',
      };
    case 'member.added':
      return { title: t('notifications:types.memberAdded'), body: role(m.role) ? t('notifications:types.memberAddedBody', { role: role(m.role) }) : '' };
    case 'member.role_changed':
      return { title: t('notifications:types.roleChanged'), body: role(m.role) ? t('notifications:types.roleChangedBody', { role: role(m.role) }) : '' };
    case 'member.suspended':
      return { title: t('notifications:types.suspended'), body: '' };
    case 'member.reactivated':
      return { title: t('notifications:types.reactivated'), body: '' };
    case 'member.removed':
      return { title: by('memberRemoved'), body: n.body ?? '' };
    case 'team.created':
      return { title: by('teamCreated', { name: iso(str(m.name)) }), body: '' };
    case 'team.deleted':
      return { title: by('teamDeleted', { name: iso(str(m.name)) }), body: '' };
    case 'org.branding_updated':
      return { title: by('workspaceUpdated'), body: '' };
    case 'goal.team_reached':
    case 'goal.you_reached':
    case 'goal.member_reached': {
      const metric = str(m.metric);
      const num = (v: unknown) => (typeof v === 'number' ? new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US').format(v) : '');
      const body = metric
        ? t('notifications:types.goalBody', {
            metric: t(`dashboard:goals.metric.${metric}`, { defaultValue: metric }),
            period: t(`dashboard:goals.period.${str(m.period) || 'WEEK'}`),
            value: num(m.value),
            target: num(m.target),
          })
        : n.body ?? '';
      const title =
        n.type === 'goal.team_reached'
          ? t('notifications:types.goalTeam')
          : n.type === 'goal.you_reached'
            ? t('notifications:types.goalYou')
            : t('notifications:types.goalMember', { name: iso(str(m.memberName)) });
      return { title, body };
    }
    case 'card.saved':
    case 'card.clicked':
    case 'card.opened': {
      const key = n.type === 'card.saved' ? 'cardSaved' : n.type === 'card.opened' ? 'cardOpened' : `cardClicked.${str(m.action)}`;
      const name = str(m.name);
      const how = str(m.via) ? t(`notifications:types.cameBy.${str(m.via)}`, { defaultValue: '' }) : '';
      if (n.type === 'card.opened') return { title: t(`notifications:types.${key}`, { count: typeof m.count === 'number' ? m.count : 1 }), body: how };
      return { title: name ? t(`notifications:types.${key}By`, { name: iso(name) }) : t(`notifications:types.${key}`, { defaultValue: n.title }), body: how };
    }
    case 'platform.news': {
      const pick = (en: unknown, ar: unknown) => (locale === 'ar' ? str(ar) || str(en) : str(en) || str(ar));
      return { title: pick(m.titleEn, m.titleAr) || n.title, body: pick(m.bodyEn, m.bodyAr) };
    }
    case 'approval.approved':
      return { title: t('notifications:types.approved'), body: n.body ?? '' };
    case 'approval.rejected':
      return { title: t('notifications:types.rejected'), body: n.body ?? '' };
    default:
      return { title: n.title, body: n.body ?? '' };
  }
}

/** Where a notification to everyone can lead (APP_NEWS_PAGES in packages/shared). */
const NEWS_PAGES: Record<string, string> = { cards: '/cards', leads: '/leads', analytics: '/analytics', team: '/team', help: '/help' };

/** Where a notification leads, if anywhere. */
export function linkOf(n: Notif): string | null {
  const m = n.metadata ?? {};
  const data = (m.data ?? {}) as Record<string, unknown>;
  switch (n.type) {
    case 'lead.mentioned':
      return str(m.leadId) ? `/leads?lead=${encodeURIComponent(str(m.leadId))}` : '/leads';
    case 'lead.imported':
    case 'leads.waiting':
      return '/leads';
    case 'lead.captured':
    case 'lead.follow_up':
    case 'lead.follow_up_due':
    case 'lead.returned':
      return str(m.leadId) ? `/leads?lead=${encodeURIComponent(str(m.leadId))}` : '/leads';
    case 'task.due':
      return str(m.leadId) ? `/leads?lead=${encodeURIComponent(str(m.leadId))}` : '/leads?view=tasks';
    case 'automation.triggered':
      return str(data.leadId) ? `/leads?lead=${encodeURIComponent(str(data.leadId))}` : '/integrations?tab=automations';
    case 'automation.failed':
      return '/integrations?tab=automations';
    case 'webhook.failed':
      return '/integrations?tab=webhooks';
    case 'integration.failed':
      return '/integrations';
    case 'team.created':
      return str(m.teamId) ? `/team?team=${encodeURIComponent(str(m.teamId))}` : '/team?view=teams';
    case 'team.deleted':
      return '/team?view=teams';
    case 'org.branding_updated':
      return '/workspace';
    case 'goal.team_reached':
    case 'goal.you_reached':
    case 'goal.member_reached':
      return '/dashboard';
    case 'card.saved':
    case 'card.clicked':
    case 'card.opened':
      return str(m.leadId) ? `/leads?lead=${encodeURIComponent(str(m.leadId))}` : '/analytics';
    case 'platform.news':
      return NEWS_PAGES[str(m.page)] ?? null;
    case 'member.invited':
      return '/invitations';
    case 'card.moved_in':
      return str(m.cardId) ? `/cards/${encodeURIComponent(str(m.cardId))}` : '/cards';
    default:
      return n.type.startsWith('member.') ? '/team' : null;
  }
}

export type Bucket = 'today' | 'yesterday' | 'week' | 'earlier';
export function bucketOf(iso: string): Bucket {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = new Date(iso).getTime();
  if (t >= start) return 'today';
  if (t >= start - 86_400_000) return 'yesterday';
  if (t >= start - 6 * 86_400_000) return 'week';
  return 'earlier';
}
