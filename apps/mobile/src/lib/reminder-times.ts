import type { Task } from './crm';
import type { FollowUp } from './follow-ups';

export interface Reminder {
  kind: 'task' | 'follow-up';
  at: Date;
  title: string;
  name: string | null;
  leadId: string | null;
}

const DAY = 86_400_000;
/** A task given a day and no hour is stored as midnight, UTC: brought up that morning, as the server does (task-reminders.service.ts). */
const MORNING = 7 * 3_600_000;
/** iOS keeps 64 at most; the rest are set as these go by. */
const MOST = 50;

/** What this phone should bring up in the coming month, the soonest first. */
export function nextReminders(tasks: Pick<Task, 'title' | 'dueDate' | 'completed' | 'leadId' | 'lead'>[], followUps: Pick<FollowUp, 'leadId' | 'name' | 'status' | 'nextAt' | 'auto'>[], now = Date.now()): Reminder[] {
  const all: Reminder[] = [];
  for (const t of tasks) {
    if (t.completed || !t.dueDate) continue;
    const due = new Date(t.dueDate).getTime();
    all.push({ kind: 'task', at: new Date(due % DAY === 0 ? due + MORNING : due), title: t.title, name: t.lead?.name ?? null, leadId: t.leadId });
  }
  for (const f of followUps) if (f.status === 'ON' && f.nextAt && !f.auto) all.push({ kind: 'follow-up', at: new Date(f.nextAt), title: '', name: f.name, leadId: f.leadId });
  return all
    .filter((r) => r.at.getTime() > now + 5000 && r.at.getTime() < now + 30 * DAY)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MOST);
}
