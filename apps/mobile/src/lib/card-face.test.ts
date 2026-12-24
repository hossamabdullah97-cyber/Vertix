import { describe, expect, it } from '@jest/globals';
import { faceOf } from './card-face';

const person = { fullName: 'Salma Adel', title: 'Sales', company: 'Nile Homes', avatar: 'https://x.co/me.png', coverImage: 'https://x.co/cover.jpg' };
const card = (theme: Record<string, unknown>, vcardData: Record<string, unknown> = person) => ({ slug: 's', theme, vcardData, sections: [] });

describe('the top of a card, drawn as its design has it', () => {
  it('keeps the arrangement its owner chose', () => {
    for (const layout of ['classic', 'centered', 'spotlight', 'banner', 'split', 'minimal']) expect(faceOf(card({ layout }), null, false).layout).toBe(layout);
  });
  it('takes a photo saved as a PNG for the person, not for a logo', () => {
    expect(faceOf(card({ layout: 'centered' }), null, false)).toMatchObject({ avatar: person.avatar, photo: person.coverImage, logo: '' });
  });
  it('fills the spotlight with the person, and the others with the cover', () => {
    expect(faceOf(card({ layout: 'spotlight' }), null, false).photo).toBe(person.avatar);
    expect(faceOf(card({ layout: 'spotlight' }, { ...person, avatar: '' }), null, false).photo).toBe(person.coverImage);
    expect(faceOf(card({ layout: 'minimal' }), null, false).photo).toBe('');
  });
  it('writes in white or in ink, whichever is read on what is there', () => {
    const plain = { ...person, coverImage: '' };
    expect(faceOf(card({ accent: '#FFC22E' }, plain), null, false).top).toBe('#14171C');
    expect(faceOf(card({ accent: '#14284B' }, plain), null, false).top).toBe('#FFFFFF');
    expect(faceOf(card({ layout: 'minimal' }), null, false).top).toBe('#14171C');
    expect(faceOf(card({ layout: 'minimal', bg: '#14171C' }), null, false)).toMatchObject({ top: '#FFFFFF', surface: '#14171C' });
    expect(faceOf(card({ layout: 'banner', accent2: '#F2A0C4' }), null, false)).toMatchObject({ panel: '#F2A0C4', onPanel: '#14171C' });
  });
  it('follows the phone at night only when the card says so', () => {
    expect(faceOf(card({ mode: 'auto' }), null, true).ink).toBe('#FFFFFF');
    expect(faceOf(card({ mode: 'light' }), null, true).ink).toBe('#14171C');
  });
  it("shows the company's logo where there is no photo, and is still a card with nothing on it", () => {
    const org = { id: 'o', name: 'Nile Homes', kind: 'COMPANY', branding: { logo: 'https://x.co/logo.png' } };
    expect(faceOf(card({}, { ...person, avatar: '' }), org, false)).toMatchObject({ avatar: '', logo: 'https://x.co/logo.png' });
    expect(faceOf({ slug: 's', theme: null, vcardData: null, sections: [] }, null, false)).toMatchObject({ layout: 'classic', name: '', photo: '' });
  });
});
