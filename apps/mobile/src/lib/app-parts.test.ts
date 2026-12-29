import { describe, expect, it } from '@jest/globals';
import { APP_PARTS } from '@/web/app-control';
import { partOf } from './app-parts';

describe('parts that can be switched off', () => {
  it('are known by their pages, and nothing else is', () => {
    expect(partOf('/scan')).toBe('scan');
    expect(partOf('/chip')).toBe('chips');
    expect(partOf('/chips')).toBe('chips');
    expect(partOf('/card/backdrop/c1')).toBe('backdrop');
    expect(partOf('/card/c1')).toBeNull();
    expect(partOf('/')).toBeNull();
    expect(partOf('/leads')).toBeNull();
  });

  it('each have a page', () => {
    const pages = ['/scan', '/chips', '/card/backdrop/x', '/card/signature/x', '/follow-ups', '/crm/import', '/company/integrations', '/register'];
    expect([...new Set(pages.map(partOf))].sort()).toEqual([...APP_PARTS].sort());
  });
});
