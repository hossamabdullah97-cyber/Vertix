import { describe, expect, it } from 'vitest';
import type { CardAction } from './client';
import { contactAfter, formProblem, formProblems, isEmptyPlan, placePaste, planForm, readForm, sameNumber } from './card-form';
import { kindByKey } from './link-kinds';

const act = (id: string, type: string, config: Record<string, unknown>, isActive = true) => ({ id, type, config, isActive, order: 0 }) as unknown as CardAction;
const plan = (vcard: Record<string, unknown>, actions: CardAction[], edit: Record<string, unknown>, about = '') => {
  const { values, buttons } = readForm(vcard, actions, about);
  return planForm(values, { ...values, ...edit } as typeof values, buttons, vcard);
};
const brief = (p: ReturnType<typeof plan>) => p.links.map((l) => `${l.action?.id ?? 'new'}:${l.key}:${l.value}`);

describe('numbers', () => {
  it('are the same however they are written', () => {
    expect(sameNumber('0100 111 2223', '+20 100 111 2223')).toBe(true);
    expect(sameNumber('00201001112223', '01001112223')).toBe(true);
    expect(sameNumber('01001112223', '01001112224')).toBe(false);
    expect(sameNumber('', '')).toBe(false);
  });
});

describe('a new card', () => {
  it('gets a call and a WhatsApp from one number, and both in the saved contact', () => {
    const p = plan({ fullName: 'Mona' }, [], { CALL: '01001112223', EMAIL: 'mona@nile.example', title: 'Sales', INSTAGRAM: 'mona' });
    expect(brief(p)).toEqual(['new:CALL:01001112223', 'new:WHATSAPP:01001112223', 'new:EMAIL:mona@nile.example', 'new:INSTAGRAM:mona']);
    expect(p.contact).toEqual({ title: 'Sales', phone: '01001112223', email: 'mona@nile.example' });
  });

  it('keeps WhatsApp apart when it is another number, or none', () => {
    expect(brief(plan({}, [], { CALL: '01001112223', sameWhatsapp: false }))).toEqual(['new:CALL:01001112223']);
    const p = plan({}, [], { WHATSAPP: '01001112224', sameWhatsapp: false });
    expect(brief(p)).toEqual(['new:WHATSAPP:01001112224']);
    expect(p.contact).toEqual({ phone: '01001112224' });
  });
});

describe('a card with buttons', () => {
  const vcard = { fullName: 'Mona', phone: '+20 100 111 2223', email: 'mona@nile.example' };
  const actions = [act('c', 'CALL', { phone: '+20 100 111 2223' }), act('w', 'WHATSAPP', { phone: '01001112223', text: 'Hi' }), act('e', 'EMAIL', { email: 'mona@nile.example' }), act('i', 'WEBSITE', { url: 'https://instagram.com/mona' })];

  it('changes nothing when nothing is changed', () => {
    expect(isEmptyPlan(plan(vcard, actions, {}))).toBe(true);
    // Reached on WhatsApp only, with nothing in the saved contact yet: still nothing to save.
    expect(isEmptyPlan(plan({}, [actions[1]], {}))).toBe(true);
  });

  it('changes the number everywhere at once', () => {
    const p = plan(vcard, actions, { CALL: '01222233344' });
    expect(brief(p)).toEqual(['c:CALL:01222233344', 'w:WHATSAPP:01222233344']);
    expect(p.contact).toEqual({ phone: '01222233344' });
  });

  it('leaves a saved number the owner made different', () => {
    expect(plan({ ...vcard, phone: '0223334444' }, actions, { CALL: '01222233344' }).contact).toBeNull();
  });

  it('removes what is emptied', () => {
    const p = plan(vcard, actions, { INSTAGRAM: '', EMAIL: '' });
    expect(brief(p)).toEqual(['e:EMAIL:', 'i:INSTAGRAM:']);
    expect(p.contact).toEqual({ email: '' });
  });

  it('gives no Call button to someone reached on WhatsApp only', () => {
    const p = plan({ phone: '01001112223' }, [actions[1]], { CALL: '01222233344' });
    expect(brief(p)).toEqual(['w:WHATSAPP:01222233344']);
    expect(p.contact).toEqual({ phone: '01222233344' });
  });

  it('puts WhatsApp on the saved number when it is switched on', () => {
    expect(brief(plan({ phone: '01001112223' }, [actions[0]], { sameWhatsapp: true }))).toEqual(['new:WHATSAPP:+20 100 111 2223']);
  });

  it('changes the button that shows before a hidden one of the same kind', () => {
    const { buttons } = readForm({}, [act('off', 'EMAIL', { email: 'a@b.co' }, false), act('on', 'EMAIL', { email: 'c@d.co' })], '');
    expect(buttons.EMAIL?.id).toBe('on');
  });

  it('says the About only when it changed', () => {
    expect(plan(vcard, actions, { about: 'New' }, 'Old').about).toBe('New');
    expect(plan(vcard, actions, {}, 'Old').about).toBeNull();
  });
});

describe('problems', () => {
  it('are said for filled rows only, and not for a WhatsApp written once', () => {
    const { values } = readForm({}, [], '');
    expect(formProblems(values)).toEqual([]);
    const bad = { ...values, CALL: '12', EMAIL: 'mona', FACEBOOK: 'mona adel' };
    expect(formProblems(bad)).toEqual(['CALL', 'EMAIL', 'FACEBOOK']);
    expect(formProblem('FACEBOOK', bad)).toBe('spaces');
  });
});

describe('a paste', () => {
  const empty = readForm({}, [], '').values;
  it('is left to the field when it is a plain name or its own number', () => {
    expect(placePaste('mona.adel', 'INSTAGRAM', empty)).toBeNull();
    expect(placePaste('mona.me', 'INSTAGRAM', empty)).toBeNull();
    expect(placePaste('+201001112223', 'CALL', empty)).toBeNull();
    expect(placePaste('hello there', 'INSTAGRAM', empty)).toBeNull();
  });

  it('becomes the username when the link is this row’s, tracking dropped', () => {
    expect(placePaste('https://www.instagram.com/mona.adel/?igsh=abc123', 'INSTAGRAM', empty)?.values).toEqual({ INSTAGRAM: 'mona.adel' });
    expect(placePaste('Check out my profile https://www.linkedin.com/in/mona-adel?trk=x', 'LINKEDIN', empty)?.values).toEqual({ LINKEDIN: 'mona-adel' });
    expect(placePaste('https://www.facebook.com/profile.php?id=100012345', 'FACEBOOK', empty)?.values).toEqual({ FACEBOOK: 'profile.php?id=100012345' });
  });

  it('goes to its own row from any other', () => {
    const p = placePaste('https://x.com/mona', 'SNAPCHAT', empty)!;
    expect(p.values).toEqual({ TWITTER: 'mona' });
    expect(p.elsewhere).toEqual(['TWITTER']);
  });

  it('fills every row from a whole bio, the number written once', () => {
    const p = placePaste('Mona +20 100 111 2223 mona@nile.example instagram.com/mona t.me/mona nilefoods.com', 'EMAIL', empty)!;
    expect(p.values).toEqual({ CALL: '+20 100 111 2223', EMAIL: 'mona@nile.example', INSTAGRAM: 'mona', WEBSITE: 'https://nilefoods.com' });
    expect(p.others.map((o) => `${o.kind.key}:${o.value}`)).toEqual(['TELEGRAM:mona']);
  });

  it('never replaces what another row holds', () => {
    const p = placePaste('https://x.com/new', 'SNAPCHAT', { ...empty, TWITTER: 'old' })!;
    expect(p.values).toEqual({});
    expect(p.taken).toEqual(['TWITTER']);
  });
});

describe('one button changed on its own', () => {
  const call = act('c', 'CALL', { phone: '01001112223' });
  const wa = act('w', 'WHATSAPP', { phone: '01001112223' });
  it('takes the saved number with it when it was its own', () => {
    expect(contactAfter({ phone: '+201001112223' }, [call], call, kindByKey('CALL')!, { phone: '01222233344' })).toEqual({ phone: '01222233344' });
    expect(contactAfter({ phone: '0223334444' }, [call], call, kindByKey('CALL')!, { phone: '01222233344' })).toEqual({});
    // The Call button still has the saved number.
    expect(contactAfter({ phone: '01001112223' }, [call, wa], wa, kindByKey('WHATSAPP')!, { phone: '01222233344' })).toEqual({});
  });
  it('fills an empty contact, and leaves a full one alone for a new button', () => {
    expect(contactAfter({}, [], undefined, kindByKey('EMAIL')!, { email: 'a@b.co' })).toEqual({ email: 'a@b.co' });
    expect(contactAfter({ email: 'x@y.co' }, [], undefined, kindByKey('EMAIL')!, { email: 'a@b.co' })).toEqual({});
  });
});
