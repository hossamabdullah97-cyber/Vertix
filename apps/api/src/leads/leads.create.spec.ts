import { ConfigService } from '@nestjs/config';
import { createLeadSchema } from '@vertex/shared';
import { LeadsService } from './leads.service';

function setup() {
  const db = {
    pipelineStage: { findFirst: jest.fn(async () => ({ id: 'stage1' })) },
    lead: { create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'lead1', ...data })) },
    leadActivity: { create: jest.fn(async (_: { data: Record<string, unknown> }) => ({})) },
    task: { create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'task1', completed: false, dueDate: data.dueDate })) },
  };
  const reminders = { watch: jest.fn() };
  const service = new LeadsService({ client: db } as never, {} as never, { emit: jest.fn(async () => {}) } as never, new ConfigService({}), {} as never, {} as never, {} as never, undefined, undefined, reminders as never);
  return { service, db, reminders };
}
const tenant = { orgId: 'org1', userId: 'u1', role: 'EMPLOYEE' } as never;

describe('LeadsService.create: a whole meeting in one request', () => {
  it('keeps where they met, their photo, how interested they are, the note, the reminder and the message sent', async () => {
    const { service, db, reminders } = setup();
    const at = '2026-12-25T08:00:00.000Z';
    await service.create(tenant, createLeadSchema.parse({ name: 'Omar', phone: '01001234567', source: 'card_scan', temperature: 'HOT', metAt: ' Cairo ICT ', photoUrl: 'https://api.example.com/uploads/a.jpg', note: 'Wants a quote', remind: { at, title: 'Follow up with Omar' }, contacted: 'WHATSAPP' }));
    expect(db.lead.create.mock.calls[0]![0].data).toMatchObject({ temperature: 'HOT', metAt: 'Cairo ICT', photoUrl: 'https://api.example.com/uploads/a.jpg', firstContactedAt: expect.any(Date), lastContactedAt: expect.any(Date) });
    expect(db.leadActivity.create.mock.calls.map(([x]) => x.data.type)).toEqual(['NOTE', 'WHATSAPP']);
    expect(db.task.create.mock.calls[0]![0].data).toMatchObject({ orgId: 'org1', assignedTo: 'u1', leadId: 'lead1', title: 'Follow up with Omar', dueDate: new Date(at) });
    expect(reminders.watch).toHaveBeenCalledWith(expect.objectContaining({ id: 'task1' }));
  });

  it('is as it was for a lead with nothing more: warm, waiting for an answer, no task', async () => {
    const { service, db, reminders } = setup();
    await service.create(tenant, createLeadSchema.parse({ name: 'Omar' }));
    const { data } = db.lead.create.mock.calls[0]![0];
    expect(data).toMatchObject({ temperature: 'WARM', source: 'manual' });
    expect(data.firstContactedAt).toBeUndefined();
    expect(db.leadActivity.create).not.toHaveBeenCalled();
    expect(db.task.create).not.toHaveBeenCalled();
    expect(reminders.watch).not.toHaveBeenCalled();
  });

  it('adds one lead when the same request comes twice, and never says what is in another workspace', async () => {
    const { service, db } = setup();
    const id = 'cm4moment000000000000001';
    db.lead.create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    const find = jest.fn(async (): Promise<unknown> => ({ id, name: 'Omar' }));
    Object.assign(db.lead, { findFirst: find });
    const body = createLeadSchema.parse({ id, name: 'Omar', note: 'Hi', remind: { at: '2026-12-25T08:00:00.000Z', title: 'x' } });
    await expect(service.create(tenant, body)).resolves.toEqual({ id, name: 'Omar' });
    expect(db.leadActivity.create).not.toHaveBeenCalled();
    expect(db.task.create).not.toHaveBeenCalled();
    find.mockResolvedValue(null);
    await expect(service.create(tenant, body)).rejects.toMatchObject({ status: 409 });
  });

  it('refuses a reminder without a time or a photo that is not an address', () => {
    expect(createLeadSchema.safeParse({ name: 'O', remind: { title: 'x' } }).success).toBe(false);
    expect(createLeadSchema.safeParse({ name: 'O', photoUrl: 'javascript:alert(1)' }).success).toBe(false);
  });
});
