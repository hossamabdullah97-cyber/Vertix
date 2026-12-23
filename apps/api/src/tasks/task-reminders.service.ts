import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LIVE_ORG } from '../common/live-org';
import { SWEEP_EVERY_MS } from '../common/background';

const HOUR = 3_600_000;
/** A task given a day and no hour (stored as midnight, UTC) is brought up that morning: 9:00 in Cairo, 10:00 in summer. */
const MORNING = 7 * HOUR;
/** A reminder missed while the server was down is still sent, up to this late. */
const LATEST = 2 * HOUR;

/** When to remind about a task due at `due`. */
export function remindAt(due: Date): Date {
  return new Date(due.getTime() % (24 * HOUR) === 0 ? due.getTime() + MORNING : due.getTime());
}

/**
 * Reminds whoever has a task when it comes due, once, as a notification (so
 * it also reaches their phone). The hourly beat looks for what falls due
 * before the next one and sets a timer for each, so a reminder is on the
 * minute without asking the database more often; a task added or moved in
 * between is timed as it is saved.
 */
@Injectable()
export class TaskRemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TaskRemindersService.name);
  private beat?: NodeJS.Timeout;
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private get db() {
    return this.prisma.client;
  }

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    const look = () => void this.sweep().catch((e) => this.logger.warn(`task reminders failed: ${(e as Error).message}`));
    this.beat = setInterval(look, SWEEP_EVERY_MS);
    this.beat.unref?.();
    // What was timed before a restart is timed again.
    look();
  }

  onModuleDestroy() {
    if (this.beat) clearInterval(this.beat);
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  /** Times what falls due before the next beat. Returns how many. */
  async sweep(now = new Date()): Promise<number> {
    const due = await this.db.task.findMany({
      where: {
        ...LIVE_ORG,
        completed: false,
        deletedAt: null,
        remindedAt: null,
        assignedTo: { not: null },
        dueDate: { gte: new Date(now.getTime() - LATEST - MORNING), lte: new Date(now.getTime() + SWEEP_EVERY_MS) },
      },
      select: { id: true, dueDate: true, completed: true },
      take: 5000,
    });
    for (const task of due) this.watch(task, now);
    return this.timers.size;
  }

  /** Times a task's reminder if it comes before the next beat; a later one is found by the beat before it. */
  watch(task: { id: string; dueDate: Date | null; completed: boolean }, now = new Date()) {
    const set = this.timers.get(task.id);
    if (set) clearTimeout(set);
    this.timers.delete(task.id);
    if (!task.dueDate || task.completed) return;
    const wait = remindAt(task.dueDate).getTime() - now.getTime();
    if (wait < -LATEST || wait > SWEEP_EVERY_MS) return;
    const timer = setTimeout(() => {
      this.timers.delete(task.id);
      void this.remind(task.id).catch((e) => this.logger.warn(`task reminder failed: ${(e as Error).message}`));
    }, Math.max(0, wait));
    timer.unref?.();
    this.timers.set(task.id, timer);
  }

  /** Sends one reminder, if the task still stands and it has not gone out. */
  async remind(id: string, now = new Date()): Promise<boolean> {
    // As it is now: it may have been done, moved or deleted since it was timed.
    const task = await this.db.task.findFirst({
      where: { id, ...LIVE_ORG, completed: false, deletedAt: null, remindedAt: null },
      select: { id: true, orgId: true, title: true, assignedTo: true, dueDate: true, lead: { select: { id: true, name: true, company: true } } },
    });
    if (!task?.assignedTo || !task.dueDate || remindAt(task.dueDate).getTime() > now.getTime() + 60_000) return false;
    // Claimed by count, so two servers remind only once.
    const claimed = await this.db.task.updateMany({ where: { id, remindedAt: null, completed: false }, data: { remindedAt: now } });
    if (!claimed.count) return false;
    await this.notifications.notify({
      userId: task.assignedTo,
      orgId: task.orgId,
      type: 'task.due',
      category: 'CRM',
      priority: 'HIGH',
      title: task.title,
      body: [task.lead?.name, task.lead?.company].filter(Boolean).join(' · ') || undefined,
      metadata: { taskId: task.id, leadId: task.lead?.id ?? null, name: task.lead?.name ?? null },
    });
    return true;
  }
}
