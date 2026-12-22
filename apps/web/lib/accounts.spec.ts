import { describe, expect, it } from 'vitest';
import { accountProblem, checkUrl } from './accounts';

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
    // What Facebook's own links end in.
    expect(accountProblem('FACEBOOK', 'profile.php?id=100012345678901')).toBeNull();
    expect(accountProblem('FACEBOOK', 'share/1AbCdEf')).toBeNull();
  });
});

describe('the profile Check opens', () => {
  it('is the link the button will hold', () => {
    expect(checkUrl('INSTAGRAM', 'mona.adel')).toBe('https://instagram.com/mona.adel');
    expect(checkUrl('TIKTOK', '@mona')).toBe('https://tiktok.com/@mona');
    expect(checkUrl('INSTAGRAM', 'mona adel')).toBeNull();
  });
});
