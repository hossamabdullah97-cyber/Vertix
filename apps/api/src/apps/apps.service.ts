import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@vertex/db';
import { APP_PARTS, APP_PLATFORMS, type AppControlInput, type AppDeviceView, type AppNewsInput, type AppOpenInput, type AppPart, type AppPlatform, type AppPlatformView, type AppRules, type AppsView, type AppWords } from '@vertex/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsService } from '../auth/sessions.service';
import { dayOf } from '../usage/usage-tracker';
import { PushService } from '../notifications/push.service';

const DAY = 86_400_000;
const PAGE = 50;
/** The rules change rarely and are read at every opening of the app. */
const RULES_FOR_MS = 15_000;

type Control = { platform: string; minUpdateAt: Date | null; maintenance: Prisma.JsonValue; notice: Prisma.JsonValue; off: string[]; link: string | null };

const words = (v: Prisma.JsonValue): AppWords | null => {
  const w = v as { en?: unknown; ar?: unknown } | null;
  if (!w || typeof w !== 'object') return null;
  const [en, ar] = [typeof w.en === 'string' ? w.en : '', typeof w.ar === 'string' ? w.ar : ''];
  return en || ar ? { en, ar } : null;
};
const partsOf = (off: string[]): AppPart[] => APP_PARTS.filter((p) => off.includes(p));

/** Sign-ins made in the app. Those of versions that did not yet say which phone they are on are known by these alone. */
const APP_UA = Prisma.sql`"userAgent" LIKE 'VertexConnectApp/%'`;
const UA_PLATFORM = Prisma.sql`CASE WHEN "userAgent" LIKE '%Android%' THEN 'android' ELSE 'ios' END`;

/**
 * The phone app, for the people who run it: which phones it is on and who
 * uses it, and what each platform's app is told when it opens (update first,
 * closed for now, a notice, parts switched off, where to download it).
 */
@Injectable()
export class AppsService {
  private readonly logger = new Logger(AppsService.name);
  private readonly kept = new Map<string, { at: number; row: Control | null }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly push: PushService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  // ---- what the app asks ----

  /** The app opened on a phone: noted, and answered with what holds for its platform. */
  async open(input: AppOpenInput, who: { userId: string; sessionId: string } | null): Promise<AppRules> {
    await this.note(input, who).catch((e) => this.logger.warn(`app opening not noted: ${(e as Error).message}`));
    return this.rules(input.platform);
  }

  private async note({ id, updateAt, platform, ...said }: AppOpenInput, who: { userId: string; sessionId: string } | null) {
    const now = new Date();
    const data = { platform, ...said, ...(updateAt ? { updateAt: new Date(updateAt) } : {}), lastSeenAt: now, sessionId: who?.sessionId ?? null, ...(who ? { userId: who.userId } : {}) };
    await this.db.appInstall.upsert({ where: { id }, create: { id, ...data, firstSeenAt: now }, update: { ...data, opens: { increment: 1 } } });
  }

  private async control(platform: AppPlatform): Promise<Control | null> {
    const kept = this.kept.get(platform);
    if (kept && Date.now() - kept.at < RULES_FOR_MS) return kept.row;
    const row = await this.db.appControl.findUnique({ where: { platform } });
    this.kept.set(platform, { at: Date.now(), row });
    return row;
  }

  async rules(platform: AppPlatform): Promise<AppRules> {
    const c = await this.control(platform);
    const said = words(c?.notice ?? null);
    const n = c?.notice as { id?: string; url?: string | null } | null;
    return {
      minUpdateAt: c?.minUpdateAt?.toISOString() ?? null,
      maintenance: words(c?.maintenance ?? null),
      notice: said ? { id: n?.id ?? '1', ...said, url: n?.url ?? null } : null,
      off: partsOf(c?.off ?? []),
    };
  }

  /** Where the download link leads on this kind of device (null: the website's own answer), counted when a person opened it. */
  async link(device: 'android' | 'ios' | 'desktop', count: boolean): Promise<{ url: string | null }> {
    if (count) {
      const day = dayOf(new Date());
      await this.db.appLinkDay
        .upsert({ where: { day_platform: { day, platform: device } }, create: { day, platform: device, count: 1 }, update: { count: { increment: 1 } } })
        .catch((e) => this.logger.warn(`download not counted: ${(e as Error).message}`));
    }
    return { url: (await this.control(device === 'ios' ? 'ios' : 'android'))?.link ?? null };
  }

  // ---- what the console shows ----

  /** Every phone known: the ones that say what they are, and for older versions one per person signed in on that platform. */
  private devicesSql(platform?: AppPlatform) {
    const only = platform ? Prisma.sql`WHERE d.platform = ${platform}` : Prisma.empty;
    return Prisma.sql`
      SELECT d.* FROM (
        SELECT i.id, i.platform, i.model, i.os, i.version, i."updateAt", i."firstSeenAt", i."lastSeenAt", i."userId", s.id AS "sessionId"
        FROM app_installs i
        LEFT JOIN auth_sessions s ON s.id = i."sessionId" AND s."revokedAt" IS NULL AND s."expiresAt" > (now() AT TIME ZONE 'UTC')
        UNION ALL
        SELECT * FROM (
          SELECT DISTINCT ON (a."userId", a.platform) a.id, a.platform, NULL::text, NULL::text, NULL::text, NULL::timestamp, a."createdAt", a."lastSeenAt", a."userId", a.id AS "sessionId"
          FROM (SELECT id, "userId", "createdAt", "lastSeenAt", ${UA_PLATFORM} AS platform FROM auth_sessions WHERE ${APP_UA} AND "revokedAt" IS NULL AND "expiresAt" > (now() AT TIME ZONE 'UTC')) a
          WHERE NOT EXISTS (SELECT 1 FROM app_installs i WHERE i."userId" = a."userId" AND i.platform = a.platform)
          ORDER BY a."userId", a.platform, a."lastSeenAt" DESC
        ) old
      ) d ${only}`;
  }

  /** Who used which, by day: from what was noted, and from sign-ins kept from before it was. */
  private usesSql(from: string) {
    return Prisma.sql`
      SELECT substr(feature, 4) AS place, "userId", day FROM activity_days WHERE feature IN ('on:web', 'on:android', 'on:ios') AND day >= ${from}
      UNION
      SELECT CASE WHEN ${APP_UA} THEN ${UA_PLATFORM} ELSE 'web' END, "userId", to_char("lastSeenAt", 'YYYY-MM-DD') FROM auth_sessions WHERE to_char("lastSeenAt", 'YYYY-MM-DD') >= ${from}`;
  }

  async view(now = new Date()): Promise<AppsView> {
    const day = (back: number) => dayOf(new Date(now.getTime() - back * DAY));
    const uses = this.usesSql(day(29));
    const [devices, people, active, where, perDay, versions, links, reach, errors, controls] = await Promise.all([
      this.db.$queryRaw<{ platform: string; n: number; signed: number }[]>`SELECT platform, count(*)::int AS n, count("sessionId")::int AS signed FROM (${this.devicesSql()}) x GROUP BY platform`,
      this.db.$queryRaw<{ platform: string; n: number; fresh: number }[]>`
        SELECT p.platform, count(*)::int AS n, count(*) FILTER (WHERE u."createdAt" >= ${new Date(now.getTime() - 30 * DAY)})::int AS fresh
        FROM (SELECT platform, "userId" FROM app_installs WHERE "userId" IS NOT NULL UNION SELECT ${UA_PLATFORM}, "userId" FROM auth_sessions WHERE ${APP_UA}) p
        JOIN users u ON u.id = p."userId" AND u."deletedAt" IS NULL GROUP BY p.platform`,
      this.db.$queryRaw<{ place: string; today: number; week: number; month: number }[]>`
        SELECT place, count(DISTINCT "userId") FILTER (WHERE day = ${day(0)})::int AS today, count(DISTINCT "userId") FILTER (WHERE day >= ${day(6)})::int AS week, count(DISTINCT "userId")::int AS month
        FROM (${uses}) x GROUP BY place`,
      this.db.$queryRaw<{ app: number; web: number; both: number }[]>`
        SELECT count(*) FILTER (WHERE app AND NOT web)::int AS app, count(*) FILTER (WHERE web AND NOT app)::int AS web, count(*) FILTER (WHERE app AND web)::int AS both
        FROM (SELECT "userId", bool_or(place = 'web') AS web, bool_or(place <> 'web') AS app FROM (${uses}) x GROUP BY "userId") p`,
      this.db.$queryRaw<{ day: string; place: string; n: number }[]>`SELECT day, place, count(DISTINCT "userId")::int AS n FROM (${uses}) x WHERE place <> 'web' GROUP BY day, place`,
      this.db.$queryRaw<{ platform: string; version: string | null; updateAt: Date | null; n: number }[]>`
        SELECT platform, version, "updateAt", count(*)::int AS n FROM (${this.devicesSql()}) x GROUP BY platform, version, "updateAt" ORDER BY "updateAt" DESC NULLS LAST`,
      this.db.appLinkDay.groupBy({ by: ['platform'], where: { day: { gte: day(29) } }, _sum: { count: true } }),
      this.db.appPushToken.groupBy({ by: ['platform'], _count: { _all: true } }),
      this.db.errorGroup.findMany({ where: { source: 'APP', resolvedAt: null }, select: { userAgent: true } }),
      this.db.appControl.findMany(),
    ]);

    const of = (platform: AppPlatform): AppPlatformView => {
      const d = devices.find((r) => r.platform === platform);
      const p = people.find((r) => r.platform === platform);
      const a = active.find((r) => r.place === platform);
      const c = controls.find((r) => r.platform === platform);
      const said = words(c?.notice ?? null);
      const n = c?.notice as { id?: string; url?: string | null } | null;
      const sum = (names: string[]) => links.filter((r) => names.includes(r.platform)).reduce((s, r) => s + (r._sum.count ?? 0), 0);
      return {
        devices: d?.n ?? 0,
        signedIn: d?.signed ?? 0,
        people: p?.n ?? 0,
        newPeople: p?.fresh ?? 0,
        today: a?.today ?? 0,
        week: a?.week ?? 0,
        month: a?.month ?? 0,
        // On a computer the link hands out the Android file.
        downloads: sum(platform === 'android' ? ['android', 'desktop'] : ['ios']),
        reach: reach.find((r) => r.platform === platform)?._count._all ?? 0,
        errors: errors.filter((e) => e.userAgent?.startsWith(`${platform}:`)).length,
        versions: versions.filter((v) => v.platform === platform).map((v) => ({ updateAt: v.updateAt?.toISOString() ?? null, version: v.version, devices: v.n })),
        rules: { minUpdateAt: c?.minUpdateAt?.toISOString() ?? null, maintenance: words(c?.maintenance ?? null), notice: said ? { id: n?.id ?? '1', ...said, url: n?.url ?? null } : null, off: partsOf(c?.off ?? []), link: c?.link ?? null },
      };
    };
    const w = where[0] ?? { app: 0, web: 0, both: 0 };
    return {
      android: of('android'),
      ios: of('ios'),
      where: { app: w.app, web: w.web, both: w.both },
      daily: Array.from({ length: 30 }, (_, i) => {
        const at = day(29 - i);
        const on = (place: string) => perDay.find((r) => r.day === at && r.place === place)?.n ?? 0;
        return { day: at, android: on('android'), ios: on('ios') };
      }),
    };
  }

  async devices(filter: { platform?: string; search?: string; page?: number }): Promise<{ rows: AppDeviceView[]; more: boolean }> {
    const platform = APP_PLATFORMS.find((p) => p === filter.platform);
    const page = Math.max(0, Math.floor(filter.page ?? 0) || 0);
    const like = filter.search?.trim() ? `%${filter.search.trim().replace(/[\\%_]/g, '\\$&')}%` : null;
    const rows = await this.db.$queryRaw<(Omit<AppDeviceView, 'user' | 'firstSeenAt' | 'lastSeenAt' | 'updateAt'> & { firstSeenAt: Date; lastSeenAt: Date; updateAt: Date | null; userId: string | null; name: string | null; email: string | null })[]>`
      SELECT x.*, u.name, u.email FROM (${this.devicesSql(platform)}) x
      LEFT JOIN users u ON u.id = x."userId" AND u."deletedAt" IS NULL
      ${like ? Prisma.sql`WHERE u.name ILIKE ${like} OR u.email ILIKE ${like} OR x.model ILIKE ${like}` : Prisma.empty}
      ORDER BY x."lastSeenAt" DESC, x.id LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`;
    return {
      more: rows.length > PAGE,
      rows: rows.slice(0, PAGE).map(({ userId, name, email, ...r }) => ({
        ...r,
        firstSeenAt: r.firstSeenAt.toISOString(),
        lastSeenAt: r.lastSeenAt.toISOString(),
        updateAt: r.updateAt?.toISOString() ?? null,
        user: userId && email ? { id: userId, name, email } : null,
      })),
    };
  }

  /** Signs one phone out: a lost one, say. Only a sign-in made in the app. */
  async signOut(sessionId: string, actorId: string) {
    const s = await this.db.authSession.findUnique({ where: { id: sessionId }, select: { userId: true, userAgent: true } });
    const phone = !!s && (!!s.userAgent?.startsWith('VertexConnectApp/') || (await this.db.appInstall.count({ where: { sessionId } })) > 0);
    if (!s || !phone) throw new NotFoundException('Device not found');
    await this.sessions.revoke(s.userId, sessionId);
    this.logger.log(`[platform-admin] actor=${actorId} action=SIGN_OUT_DEVICE target=User:${s.userId}`);
    return { ok: true as const };
  }

  /**
   * Tells everyone with the app something: under the bell, and on the lock
   * screen of the phones that can be reached. Whoever turned the platform's
   * own notifications off is left alone.
   */
  async news(input: AppNewsInput, actorId: string): Promise<{ people: number; phones: number }> {
    const to = [...new Set(input.to)];
    const people = await this.db.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT u.id FROM (${this.devicesSql()}) d JOIN users u ON u.id = d."userId" AND u."deletedAt" IS NULL
      WHERE d.platform IN (${Prisma.join(to)}) AND d."sessionId" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM notification_preferences p WHERE p."userId" = u.id AND p.category = 'SYSTEM' AND NOT p."inApp")`;
    const ids = people.map((p) => p.id);
    const { title, body } = input;
    const n = {
      type: 'platform.news',
      category: 'SYSTEM',
      priority: 'MEDIUM' as const,
      title: title.en || title.ar,
      body: body.en || body.ar || undefined,
      metadata: { newsId: randomUUID().slice(0, 8), titleEn: title.en, titleAr: title.ar, bodyEn: body.en, bodyAr: body.ar, page: input.page },
    };
    for (let i = 0; i < ids.length; i += 1000) await this.db.notification.createMany({ data: ids.slice(i, i + 1000).map((userId) => ({ ...n, userId })) });
    const phones = ids.length ? await this.db.appPushToken.count({ where: { userId: { in: ids }, platform: { in: to } } }) : 0;
    // Not waited for: many phones take a while.
    if (phones) void this.push.sendAll(ids, to, n).then((sent) => this.logger.log(`news ${n.metadata.newsId}: ${sent} of ${phones} phones`));
    this.logger.log(`[platform-admin] actor=${actorId} action=APP_NEWS target=App:${to.join('+')} metadata=${JSON.stringify({ people: ids.length, phones, title })}`);
    return { people: ids.length, phones };
  }

  /** Changes what a platform's app is told. */
  async set(platform: string, input: AppControlInput, actorId: string) {
    const known = APP_PLATFORMS.find((p) => p === platform);
    if (!known) throw new NotFoundException('No such app');
    const { minUpdateAt, maintenance, notice, ...rest } = input;
    const json = (v: object | null) => (v === null ? Prisma.DbNull : (v as Prisma.InputJsonObject));
    const data = {
      ...rest,
      ...(minUpdateAt !== undefined ? { minUpdateAt: minUpdateAt ? new Date(minUpdateAt) : null } : {}),
      ...(maintenance !== undefined ? { maintenance: json(maintenance) } : {}),
      // A new one is shown again to whoever dismissed the last.
      ...(notice !== undefined ? { notice: json(notice && { id: randomUUID().slice(0, 8), ...notice }) } : {}),
    };
    await this.db.appControl.upsert({ where: { platform: known }, create: { platform: known, ...data }, update: data });
    this.kept.delete(known);
    this.logger.log(`[platform-admin] actor=${actorId} action=APP_CONTROL target=App:${known} metadata=${JSON.stringify(input)}`);
    return { ok: true as const };
  }
}
