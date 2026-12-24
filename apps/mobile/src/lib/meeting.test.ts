import { describe, expect, it } from '@jest/globals';
import { alreadyKept, enough, meetingBody, newId, NOBODY, placesFor, stay, type Moment } from './meeting';

const now = new Date(2026, 11, 24, 15, 0);
const at = now.getTime();
const omar = { ...NOBODY, name: 'Omar', phone: '01001234567', website: 'omar.co' };
const moment: Moment = { place: 'Cairo ICT', warmth: 'HOT', note: 'Wants a quote', remind: 'tomorrow' };

describe('a meeting, taken down at once', () => {
  it('goes out as one request, with the reminder and the message in it', () => {
    const b = meetingBody(omar, moment, { id: 'x', source: 'card_scan', extra: '12 Nile St', task: 'Follow up with Omar', whatsapp: true }, now);
    expect(b).toMatchObject({ id: 'x', source: 'card_scan', name: 'Omar', temperature: 'HOT', metAt: 'Cairo ICT', note: 'Wants a quote\nomar.co\n12 Nile St', contacted: 'WHATSAPP' });
    expect(new Date(b.remind!.at)).toEqual(new Date(2026, 11, 25, 10, 0));
    expect(meetingBody(omar, { ...moment, remind: null, place: ' ' }, { id: 'x', source: 'in_person', task: 'x', whatsapp: false }, now)).toMatchObject({ remind: undefined, metAt: undefined, contacted: undefined });
  });
  it('stays in touch instead of reminding once, with someone who can be written to', () => {
    const more = { id: 'x', source: 'card_scan' as const, task: 'x', whatsapp: false };
    expect(meetingBody(omar, { ...moment, follow: 'ar' }, more, now)).toMatchObject({ followUp: { lang: 'ar' }, remind: undefined });
    expect(meetingBody({ ...NOBODY, name: 'Omar' }, { ...moment, follow: 'ar' }, more, now).followUp).toBeUndefined();
  });
  it('is likely where the last one was, else at the occasion on today', () => {
    const fair = [{ id: 'o', name: 'Cairo ICT', startsOn: '2026-12-23', endsOn: '2026-12-26' }];
    const old = [{ metAt: 'The club', createdAt: new Date(at - 5 * 86_400_000).toISOString() }];
    stay('');
    expect(placesFor([], old, at)).toEqual({ likely: '', places: ['The club'] });
    expect(placesFor(fair, old, at)).toEqual({ likely: 'Cairo ICT', places: ['Cairo ICT', 'The club'] });
    stay('Hall 2', at - 60_000);
    expect(placesFor(fair, old, at)).toEqual({ likely: 'Hall 2', places: ['Cairo ICT', 'Hall 2', 'The club'] });
    expect(placesFor([], [], at + 13 * 3_600_000).likely).toBe('');
    stay('');
  });
  it('knows someone kept before by their number however it is written, or their address', () => {
    const kept = [{ id: 1, phone: '+20 100 123 4567', email: null }, { id: 2, phone: null, email: 'Mona@Nile.co' }];
    expect(alreadyKept(kept, omar)?.id).toBe(1);
    expect(alreadyKept(kept, { phone: '', email: 'mona@nile.co' })?.id).toBe(2);
    expect(alreadyKept(kept, { phone: '', email: '' })).toBeUndefined();
  });
  it('gives each an id the server takes', () => {
    expect(newId()).toMatch(/^[a-z0-9]{20,36}$/);
    expect(newId()).not.toBe(newId());
  });
  it('needs a name or a way to reach them', () => {
    expect(enough({ ...NOBODY, company: 'Nile' })).toBe(false);
    expect(enough({ ...NOBODY, phone: '010' })).toBe(true);
  });
});
