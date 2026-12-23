import { TaskRemindersService, remindAt } from './task-reminders.service';

const NOW = new Date('2026-12-23T12:00:00Z');
const inMinutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

function setup(found: Record<string, unknown> | null = null, claim = 1) {
  const db = {
    task: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(found),
      updateMany: jest.fn().mockResolvedValue({ count: claim }),
    },
  };
  const notifications = { notify: jest.fn().mockResolvedValue(undefined) };
  return { service: new TaskRemindersService({ client: db } as never, notifications as never), db, notifications };
}
const task = (over: Record<string, unknown> = {}) => ({ id: 't1', orgId: 'o1', title: 'Contact Mona', assignedTo: 'u1', dueDate: NOW, lead: { id: 'L1', name: 'Mona Adel', company: 'Acme' }, ...over });

describe('TaskRemindersService', () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW }));
  afterEach(() => jest.useRealTimers());

  it('takes a task with an hour at that hour, and one with only a day in the morning', () => {
    expect(remindAt(inMinutes(5))).toEqual(inMinutes(5));
    expect(remindAt(new Date('2026-12-24T00:00:00Z'))).toEqual(new Date('2026-12-24T07:00:00Z'));
  });

  it('reminds whoever has the task, on the minute', async () => {
    const { service, notifications } = setup(task({ dueDate: inMinutes(30) }));
    service.watch({ id: 't1', dueDate: inMinutes(30), completed: false });
    await jest.advanceTimersByTimeAsync(29 * 60_000);
    expect(notifications.notify).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', type: 'task.due', title: 'Contact Mona', body: 'Mona Adel · Acme', metadata: expect.objectContaining({ leadId: 'L1' }) }));
  });

  it('forgets a task that is done or moved past the next beat', async () => {
    const { service, db } = setup(task());
    service.watch({ id: 't1', dueDate: inMinutes(10), completed: false });
    service.watch({ id: 't1', dueDate: inMinutes(10), completed: true });
    service.watch({ id: 't2', dueDate: inMinutes(10), completed: false });
    service.watch({ id: 't2', dueDate: inMinutes(3000), completed: false });
    await jest.advanceTimersByTimeAsync(3 * 3_600_000);
    expect(db.task.findFirst).not.toHaveBeenCalled();
  });

  it('says it once when two servers try', async () => {
    const { service, notifications } = setup(task(), 0);
    await expect(service.remind('t1', NOW)).resolves.toBe(false);
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('leaves alone a task moved to later since it was timed', async () => {
    const { service, db } = setup(task({ dueDate: inMinutes(500) }));
    await expect(service.remind('t1', NOW)).resolves.toBe(false);
    expect(db.task.updateMany).not.toHaveBeenCalled();
  });

  it('does not dig up tasks long past due', async () => {
    const { service, db } = setup();
    await service.sweep(NOW);
    expect(db.task.findMany.mock.calls[0][0].where.dueDate.gte).toEqual(inMinutes(-9 * 60));
    service.watch({ id: 'old', dueDate: inMinutes(-600), completed: false }, NOW);
    expect(jest.getTimerCount()).toBe(0);
  });
});
