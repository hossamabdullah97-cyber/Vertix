import { describe, expect, it } from 'vitest';
import { motionBetween } from './page-motion';

describe('how a page comes in on a phone', () => {
  it('slides in going deeper, and out the other way going back', () => {
    expect(motionBetween('/cards', '/cards/abc')).toBe('forward');
    expect(motionBetween('/cards/abc', '/cards')).toBe('back');
    expect(motionBetween('/dashboard', '/account')).toBe('forward');
    expect(motionBetween('/help/plans', '/help')).toBe('back');
  });
  it('only fades between the bottom bar’s places, and pages side by side', () => {
    expect(motionBetween('/dashboard', '/leads')).toBe('fade');
    expect(motionBetween('/account', '/billing')).toBe('fade');
  });
  it('stays still on the first page and on the same one', () => {
    expect(motionBetween(null, '/dashboard')).toBeNull();
    expect(motionBetween('/leads', '/leads')).toBeNull();
  });
});
