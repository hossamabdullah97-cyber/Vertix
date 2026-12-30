import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import webpush from 'web-push';
import { APP_NEWS_PAGES, type AppNewsPage } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { NotifyInput } from './notifications.service';
import { workspaceLink } from '../common/workspace-link';

export type PushLang = 'en' | 'ar';

/** What the service worker shows (apps/web/public/sw.js). */
export interface PushPayload {
  title: string;
  body: string;
  /** The page a tap opens. */
  url: string;
  /** Same tag replaces, so a burst of the same kind does not stack up. */
  tag: string;
}

/**
 * The text of a notification on the lock screen, in the device's language.
 * The app writes notifications in English and translates them as it shows
 * them (components/notifications/model.ts); a push is shown by the phone
 * itself, so its words are chosen here. Kinds not listed keep the English
 * title and body.
 */
export function pushPayload(n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'orgId'>, lang: PushLang, id?: string): PushPayload {
  const p = describe(n, lang, id);
  // A tap opens the workspace the notification came from, whichever is open.
  return { ...p, url: workspaceLink(p.url, n.orgId) };
}

function describe(n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata'>, lang: PushLang, id?: string): PushPayload {
  const m = (n.metadata ?? {}) as Record<string, unknown>;
  const ar = lang === 'ar';
  const who = n.body ?? '';
  const s = (v: unknown) => (typeof v === 'string' ? v : '');

  switch (n.type) {
    case 'lead.captured': {
      const intent = s(m.intent);
      const title =
        intent === 'MEETING'
          ? ar ? 'طلب اجتماع جديد' : 'New meeting request'
          : intent === 'QUOTE'
            ? ar ? 'طلب عرض سعر جديد' : 'New quote request'
            : ar ? 'عميل جديد' : 'New lead';
      const leadId = s(m.leadId);
      return {
        title,
        body: who || (ar ? 'ترك أحدهم بياناته على بطاقتك.' : 'Someone left their details on your card.'),
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/leads',
        tag: leadId ? `lead-${leadId}` : 'lead',
      };
    }
    case 'lead.follow_up': {
      const leadId = s(m.leadId);
      const name = s(m.name);
      const days = Math.max(1, Math.round((typeof m.waitingHours === 'number' ? m.waitingHours : 24) / 24));
      const waiting = ar
        ? days === 1 ? 'بلا رد منذ يوم' : days === 2 ? 'بلا رد منذ يومين' : `بلا رد منذ ${days} أيام`
        : days === 1 ? 'No reply for a day' : `No reply for ${days} days`;
      return {
        title: ar ? (name ? `${name} ينتظر ردك` : 'عميل ينتظر ردك') : name ? `${name} is waiting for a reply` : 'A lead is waiting for a reply',
        body: [s(m.company), waiting].filter(Boolean).join(' · '),
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/leads',
        tag: leadId ? `follow-${leadId}` : 'follow-up',
      };
    }
    case 'leads.waiting': {
      const n = typeof m.count === 'number' ? m.count : 1;
      const ways = n === 1 ? 'عميل واحد ينتظر ردك' : n === 2 ? 'عميلان ينتظران ردك' : n % 100 >= 3 && n % 100 <= 10 ? `${n} عملاء ينتظرون ردك` : `${n} ${n % 100 >= 11 ? 'عميلاً' : 'عميل'} ينتظرون ردك`;
      return {
        title: ar ? ways : n === 1 ? 'A lead is waiting for your reply' : `${n} leads are waiting for your reply`,
        body: ar ? 'مر عليهم أكثر من يومين. رسالة قصيرة تكفي.' : 'It has been more than two days. A short message is enough.',
        url: '/leads',
        tag: 'leads-waiting',
      };
    }
    case 'lead.follow_up_due': {
      const leadId = s(m.leadId);
      const name = s(m.name);
      return {
        title: ar ? (name ? `حان وقت مراسلة ${name}` : 'حان وقت المتابعة') : name ? `Time to write to ${name}` : 'Time to follow up',
        body: [s(m.company), ar ? 'رسالتك جاهزة، أرسلها بلمسة.' : 'Your message is ready to send.'].filter(Boolean).join(' · '),
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/leads',
        tag: leadId ? `follow-${leadId}` : 'follow-up',
      };
    }
    case 'lead.returned': {
      const leadId = s(m.leadId);
      const name = s(m.name);
      return {
        title: ar ? (name ? `${name} رجع لبطاقتك` : 'عميل رجع لبطاقتك') : name ? `${name} is back on your card` : 'A lead is back on your card',
        body: [s(m.company), ar ? 'وقت مناسب للتواصل.' : 'A good moment to reach out.'].filter(Boolean).join(' · '),
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/leads',
        tag: leadId ? `returned-${leadId}` : 'returned',
      };
    }
    case 'task.due': {
      // The task's own words; it was asked for, so nothing is added to them.
      const [leadId, taskId] = [s(m.leadId), s(m.taskId)];
      return {
        title: n.title,
        body: who,
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/leads?view=tasks',
        tag: `task-${taskId}`,
      };
    }
    case 'card.saved':
    case 'card.clicked':
    case 'card.opened': {
      const leadId = s(m.leadId);
      const name = s(m.name);
      const someone = name || (ar ? 'شخص' : 'Someone');
      const did = {
        WHATSAPP: ar ? 'فتح واتساب من بطاقتك' : 'opened WhatsApp from your card',
        CALL: ar ? 'ضغط على الاتصال في بطاقتك' : 'pressed call on your card',
        EMAIL: ar ? 'ضغط على البريد في بطاقتك' : 'pressed email on your card',
      }[s(m.action)];
      const how = {
        qr: ar ? 'عن طريق رمز QR' : 'From your QR code',
        tap: ar ? 'بلمس بطاقتك الذكية' : 'By tapping your NFC card',
        signature: ar ? 'من توقيع بريدك' : 'From your email signature',
        video: ar ? 'من خلفية مكالمة فيديو' : 'From your video call background',
      }[s(m.via)];
      const what = n.type === 'card.saved' ? (ar ? 'حفظ رقمك' : 'saved your contact') : n.type === 'card.opened' ? (ar ? 'فتح بطاقتك' : 'opened your card') : did ?? (ar ? 'تواصل معك من بطاقتك' : 'reached out from your card');
      return {
        title: `${someone} ${what}`,
        body: how ?? '',
        url: leadId ? `/leads?lead=${encodeURIComponent(leadId)}` : '/analytics',
        tag: n.type === 'card.opened' ? `opened-${s(m.cardId)}` : `${n.type}-${s(m.visitorId)}`,
      };
    }
    case 'platform.news': {
      const page = s(m.page);
      const pick = (en: unknown, arabic: unknown) => (ar ? s(arabic) || s(en) : s(en) || s(arabic));
      return {
        title: pick(m.titleEn, m.titleAr) || n.title,
        body: pick(m.bodyEn, m.bodyAr),
        url: page in APP_NEWS_PAGES ? APP_NEWS_PAGES[page as AppNewsPage] : '/notifications',
        tag: `news-${s(m.newsId)}`,
      };
    }
    case 'push.test':
      return {
        title: ar ? 'الإشعارات تعمل' : 'Notifications are on',
        body: ar ? 'ستصلك هنا العملاء الجدد وطلبات الاجتماعات فور وصولها.' : "New leads and meeting requests will reach you here the moment they arrive.",
        url: '/notifications',
        tag: 'push-test',
      };
    case 'member.invited': {
      const org = s(m.orgName);
      return {
        title: ar ? (org ? `دعوة للانضمام إلى ${org}` : 'دعوة للانضمام إلى مساحة عمل') : org ? `You're invited to join ${org}` : "You're invited to a workspace",
        body: who,
        url: '/invitations',
        tag: `invite-${s(m.orgId)}`,
      };
    }
    case 'automation.failed':
      return { title: ar ? 'تعذّر تشغيل أتمتة' : 'An automation failed', body: who, url: '/integrations?tab=automations', tag: n.type };
    case 'webhook.failed':
      return { title: ar ? 'تعذّر إرسال webhook' : 'A webhook could not be delivered', body: who, url: '/integrations?tab=webhooks', tag: n.type };
    default:
      return {
        title: n.title,
        body: who,
        url: n.type.startsWith('member.') ? '/team' : '/notifications',
        tag: id ? `n-${id}` : n.type,
      };
  }
}

type Phone = { id: string; token: string; lang: string };

interface Keys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

/**
 * Notifications on a device's lock screen (Web Push), for the people who
 * turn them on per device. Every in-app notification is also pushed, under
 * the same per-category preferences, so there is one switchboard.
 *
 * Off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set (generate them
 * once with `npx web-push generate-vapid-keys`, and keep them: a new pair
 * silently ends every existing subscription).
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly keys: Keys | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const publicKey = config.get<string>('VAPID_PUBLIC_KEY')?.trim();
    const privateKey = config.get<string>('VAPID_PRIVATE_KEY')?.trim();
    const subject =
      config.get<string>('VAPID_SUBJECT')?.trim() ||
      (config.get<string>('APP_PUBLIC_URL')?.startsWith('https://') ? config.get<string>('APP_PUBLIC_URL')! : 'mailto:support@example.com');
    this.keys = publicKey && privateKey ? { publicKey, privateKey, subject } : null;
    this.expo = {
      url: config.get<string>('EXPO_PUSH_URL')?.trim() || 'https://exp.host/--/api/v2/push/send',
      token: config.get<string>('EXPO_ACCESS_TOKEN')?.trim() || null,
    };
  }

  private get db() {
    return this.prisma.client;
  }

  /** Expo's push service (EXPO_PUSH_URL only for tests), and the access token if the Expo project requires one. */
  private readonly expo: { url: string; token: string | null };

  /** The key a browser subscribes with, or null when push is off on this server. */
  get publicKey(): string | null {
    return this.keys?.publicKey ?? null;
  }

  /** Records this device for the user (moving it over if it belonged to someone else). */
  async subscribe(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string }; lang: PushLang }, userAgent?: string) {
    await this.db.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, lang: sub.lang, userAgent: userAgent?.slice(0, 300) },
      update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, lang: sub.lang, userAgent: userAgent?.slice(0, 300) },
    });
    return { ok: true as const };
  }

  /** Forgets this device (only the user's own: an endpoint is not a secret worth trusting alone). */
  async unsubscribe(userId: string, endpoint: string) {
    await this.db.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { ok: true as const };
  }

  /** How many browsers the user receives pushes on. */
  async deviceCount(userId: string): Promise<number> {
    return this.db.pushSubscription.count({ where: { userId } });
  }

  /** Records a phone with the app for the user (moving it over if someone else signed in on it before). */
  async registerApp(userId: string, input: { token: string; platform: 'ios' | 'android'; lang: PushLang }, sessionId?: string) {
    await this.db.appPushToken.upsert({
      where: { token: input.token },
      create: { userId, ...input, sessionId: sessionId ?? null },
      update: { userId, platform: input.platform, lang: input.lang, sessionId: sessionId ?? null },
    });
    return { ok: true as const };
  }

  /** Forgets a phone, on signing out there (only the user's own). */
  async unregisterApp(userId: string, token: string) {
    await this.db.appPushToken.deleteMany({ where: { userId, token } });
    return { ok: true as const };
  }

  /** How many phones with the app the user receives pushes on. */
  async appDeviceCount(userId: string): Promise<number> {
    return this.db.appPushToken.count({ where: { userId } });
  }

  /**
   * Sends a notification to every device of the user. Never throws: a push is
   * a courtesy on top of the in-app notification. A device the push service
   * no longer knows (unsubscribed, app removed) is forgotten.
   */
  async send(userId: string, n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'priority' | 'orgId'>, id?: string): Promise<number> {
    const [web, app] = await Promise.all([this.sendWeb(userId, n, id), this.sendApp(userId, n, id)]);
    return web + app;
  }

  private async sendWeb(userId: string, n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'priority' | 'orgId'>, id?: string): Promise<number> {
    if (!this.keys) return 0;
    let subs: { id: string; endpoint: string; p256dh: string; auth: string; lang: string }[];
    try {
      subs = await this.db.pushSubscription.findMany({
        where: { userId },
        select: { id: true, endpoint: true, p256dh: true, auth: true, lang: true },
      });
    } catch (err) {
      this.logger.warn(`push lookup failed: ${(err as Error).message}`);
      return 0;
    }
    let sent = 0;
    await Promise.all(
      subs.map(async (sub) => {
        const payload = pushPayload(n, sub.lang === 'ar' ? 'ar' : 'en', id);
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), {
            vapidDetails: this.keys!,
            // A lead an hour late is still worth knowing about; a day late is not.
            TTL: 60 * 60 * 6,
            urgency: n.priority === 'HIGH' || n.priority === 'CRITICAL' ? 'high' : 'normal',
            topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined,
          });
          sent++;
          await this.db.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await this.db.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          } else {
            this.logger.warn(`push to ${new URL(sub.endpoint).host} failed: ${status ?? ''} ${(err as Error).message}`);
          }
        }
      }),
    );
    return sent;
  }

  /**
   * The same notification on the phones with the app, through Expo's push
   * service (which hands it to Apple's or Google's). A tap opens the page it
   * is about: the app reads the website address in its data. A phone the app
   * was removed from is forgotten.
   */
  private async sendApp(userId: string, n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'priority' | 'orgId'>, id?: string): Promise<number> {
    let phones: Phone[];
    try {
      phones = await this.db.appPushToken.findMany({ where: { userId }, select: { id: true, token: true, lang: true } });
    } catch (err) {
      this.logger.warn(`app push lookup failed: ${(err as Error).message}`);
      return 0;
    }
    return this.sendTo(phones, n, id);
  }

  /** The same words to the phones of many people, a hundred at a time (as many as Expo takes at once). Never throws. */
  async sendAll(userIds: string[], platforms: string[], n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'priority' | 'orgId'>): Promise<number> {
    let sent = 0;
    for (let i = 0; i < userIds.length; i += 500) {
      const phones = await this.db.appPushToken
        .findMany({ where: { userId: { in: userIds.slice(i, i + 500) }, platform: { in: platforms } }, select: { id: true, token: true, lang: true } })
        .catch((err) => (this.logger.warn(`app push lookup failed: ${(err as Error).message}`), [] as Phone[]));
      for (let k = 0; k < phones.length; k += 100) sent += await this.sendTo(phones.slice(k, k + 100), n);
    }
    return sent;
  }

  private async sendTo(phones: Phone[], n: Pick<NotifyInput, 'type' | 'title' | 'body' | 'metadata' | 'priority' | 'orgId'>, id?: string): Promise<number> {
    if (!phones.length) return 0;
    const m = (n.metadata ?? {}) as Record<string, unknown>;
    const messages = phones.map((p) => {
      const payload = pushPayload(n, p.lang === 'ar' ? 'ar' : 'en', id);
      return {
        to: p.token,
        title: payload.title,
        body: payload.body,
        sound: 'default',
        channelId: 'default',
        priority: n.priority === 'HIGH' || n.priority === 'CRITICAL' ? 'high' : 'default',
        ttl: 60 * 60 * 6,
        data: { url: payload.url, ...(typeof m.leadId === 'string' ? { leadId: m.leadId } : {}), ...(n.orgId ? { orgId: n.orgId } : {}), ...(id ? { notificationId: id } : {}) },
      };
    });
    let tickets: { status: 'ok' | 'error'; message?: string; details?: { error?: string } }[];
    try {
      const res = await fetch(this.expo.url, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(this.expo.token ? { authorization: `Bearer ${this.expo.token}` } : {}),
        },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        this.logger.warn(`app push failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
        return 0;
      }
      tickets = ((await res.json()) as { data?: typeof tickets }).data ?? [];
    } catch (err) {
      this.logger.warn(`app push failed: ${(err as Error).message}`);
      return 0;
    }
    let sent = 0;
    await Promise.all(
      tickets.map(async (t, i) => {
        const phone = phones[i];
        if (!phone) return;
        if (t.status === 'ok') {
          sent++;
          await this.db.appPushToken.update({ where: { id: phone.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
        } else if (t.details?.error === 'DeviceNotRegistered') {
          await this.db.appPushToken.delete({ where: { id: phone.id } }).catch(() => undefined);
        } else {
          this.logger.warn(`app push refused: ${t.details?.error ?? ''} ${t.message ?? ''}`);
        }
      }),
    );
    return sent;
  }
}
