import { describe, expect, it } from 'vitest';
import { accountProblem, checkUrl, readPasted } from './accounts';

describe('a username as typed', () => {
  it('takes names with dots, dashes and underscores, and an @ in front', () => {
    expect(accountProblem('INSTAGRAM', 'mona.adel')).toBeNull();
    expect(accountProblem('TIKTOK', '@mona_adel')).toBeNull();
    expect(accountProblem('LINKEDIN', 'mona-adel-123')).toBeNull();
    expect(accountProblem('INSTAGRAM', 'منى.عادل')).toBeNull();
  });

  it('says what is wrong with a mistyped one', () => {
    expect(accountProblem('INSTAGRAM', 'mona adel')).toBe('spaces');
    expect(accountProblem('INSTAGRAM', 'mona!adel')).toBe('chars');
    expect(accountProblem('INSTAGRAM', 'https://tiktok.com/@mona')).toBe('otherSite');
    expect(accountProblem('WEBSITE', 'mona')).toBe('url');
  });

  it('takes the network’s own whole link', () => {
    expect(accountProblem('INSTAGRAM', 'https://www.instagram.com/mona.adel/')).toBeNull();
    expect(accountProblem('WEBSITE', 'mona.example')).toBeNull();
  });
});

describe('a paste from the app’s Copy link', () => {
  it('becomes the username when it is this network’s', () => {
    expect(readPasted('INSTAGRAM', 'https://www.instagram.com/mona.adel?igsh=abc123')).toEqual({ value: 'mona.adel' });
    expect(readPasted('TIKTOK', 'https://www.tiktok.com/@mona_adel?_t=xyz')).toEqual({ value: 'mona_adel' });
  });

  it('finds the link inside an app’s share text', () => {
    expect(readPasted('LINKEDIN', 'Check out my profile on LinkedIn https://www.linkedin.com/in/mona-adel')).toEqual({ value: 'mona-adel' });
  });

  it('says which network a link belongs to when it is another’s', () => {
    const r = readPasted('INSTAGRAM', 'https://www.facebook.com/mona.adel');
    expect(r && 'other' in r && r.other.key).toBe('FACEBOOK');
  });

  it('keeps a plain name, without its @', () => {
    expect(readPasted('TWITTER', '@mona')).toEqual({ value: 'mona' });
  });
});

describe('the profile Check opens', () => {
  it('is the link the button will hold', () => {
    expect(checkUrl('INSTAGRAM', 'mona.adel')).toBe('https://instagram.com/mona.adel');
    expect(checkUrl('TIKTOK', '@mona')).toBe('https://tiktok.com/@mona');
    expect(checkUrl('INSTAGRAM', 'mona adel')).toBeNull();
  });
});
