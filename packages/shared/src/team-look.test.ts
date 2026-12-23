import { describe, expect, it } from 'vitest';
import { teamLookFrom, teamLookOf, withTeamLook } from './team-look';

const card = { theme: { accent: '#111111', font: 'cairo', logo: 'https://x.test/own.png', brand: false, lang: 'ar' }, vcardData: { fullName: 'Mona', coverImage: 'https://x.test/mine.jpg' } };
const look = { accent: '#7A1FA2', bg: '#14171C', font: 'changa', cover: 'dots', coverH: 300, lang: 'en', layout: 'split' };

describe('the look a company shares', () => {
  it('lays over a card only the parts that are locked', () => {
    const branding = { logo: 'l', team: teamLookFrom(look, { coverImage: '' }, { colors: true }) };
    const shown = withTeamLook(card, branding);
    expect(shown.theme).toMatchObject({ accent: '#7A1FA2', bg: '#14171C', accent2: null, font: 'cairo', lang: 'ar' });
    expect(shown.vcardData).toBe(card.vcardData);
    expect(card.theme.accent).toBe('#111111');
  });

  it('takes the cover whole, its photo included, and the workspace’s logo', () => {
    const shown = withTeamLook(card, { team: teamLookFrom(look, { coverImage: 'https://x.test/hq.jpg' }, { cover: true, logo: true }) });
    expect(shown.theme).toMatchObject({ cover: 'dots', coverH: 300, logo: null, brand: true, accent: '#111111' });
    expect(shown.vcardData).toEqual({ fullName: 'Mona', coverImage: 'https://x.test/hq.jpg' });
  });

  it('leaves a card alone when nothing is locked, or the branding is not understood', () => {
    for (const branding of [null, undefined, 'x', {}, { team: null }, { team: { locks: { colors: 'yes', what: true } } }]) {
      expect(teamLookOf(branding)).toBeNull();
      expect(withTeamLook(card, branding)).toBe(card);
    }
  });
});
