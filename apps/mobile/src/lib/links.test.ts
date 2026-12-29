import { describe, expect, it, jest } from '@jest/globals';
jest.mock('./config', () => ({ WEB_BASE: 'https://app.example.com' }));
import { appRoute } from './links';

describe('appRoute', () => {
  it('opens a lead from a notification or an email, in its workspace', () => {
    expect(appRoute('https://app.example.com/leads?lead=L1&org=O1')).toBe('/lead/L1?org=O1');
    expect(appRoute('/leads?lead=L1')).toBe('/lead/L1');
  });

  it("maps the website's pages to the app's screens", () => {
    expect(appRoute('https://app.example.com/dashboard')).toBe('/');
    expect(appRoute('https://app.example.com/leads/')).toBe('/leads');
    expect(appRoute('/notifications')).toBe('/notifications');
    expect(appRoute('/notifications?settings=1')).toBe('/account/notifications');
    expect(appRoute('/leads?view=tasks')).toBe('/tasks');
    expect(appRoute('/analytics?view=chips&org=O1')).toBe('/stats/chips?org=O1');
    expect(appRoute('/tags')).toBe('/chips');
    expect(appRoute('/invitations')).toBe('/invitations');
    expect(appRoute('/help/create-card')).toBe('/help/create-card');
    expect(appRoute('/cards/C1?org=O2')).toBe('/card/C1?org=O2');
    expect(appRoute('/cards/C1?tab=brand&org=O2')).toBe('/card/edit/C1?open=brand&org=O2');
    expect(appRoute('/cards/C1/signature')).toBe('/card/signature/C1');
    expect(appRoute('/cards/C1/backdrop?org=O2')).toBe('/card/backdrop/C1?org=O2');
  });

  it('opens a page without its own screen in the website view', () => {
    expect(appRoute('/developers')).toBe('/web?path=%2Fdevelopers');
    expect(appRoute('/workspace?section=files&org=o1')).toBe('/company/files?org=o1');
    expect(appRoute('/team?view=roles')).toBe('/team?view=roles');
    expect(appRoute('/team?team=t1&org=o1&x=1')).toBe('/team?team=t1&org=o1');
    expect(appRoute('/team')).toBe('/team');
    expect(appRoute('/integrations?tab=webhooks&org=o1')).toBe('/company/integrations?tab=webhooks&org=o1');
    expect(appRoute('vertexconnect://company/integrations?connected=hubspot')).toBe('/company/integrations?connected=hubspot');
    expect(appRoute('/workspace?section=sso')).toBe('/company/sso');
    expect(appRoute('/analytics/events/o1?org=o2')).toBe('/crm/occasion/o1?org=o2');
  });

  it("leaves visitors' pages and other sites alone", () => {
    expect(appRoute('https://app.example.com/c/mona')).toBeNull();
    expect(appRoute('https://app.example.com/t/04A1B2')).toBeNull();
    expect(appRoute('https://evil.example.net/leads?lead=L1')).toBeNull();
  });

  it("keeps the app's own links", () => {
    expect(appRoute('vertexconnect://lead/L1')).toBe('/lead/L1');
    expect(appRoute('vertexconnect://notifications')).toBe('/notifications');
  });

  it('leaves a sign-in handed back by the website to the sign-in screen', () => {
    expect(appRoute('vertexconnect://auth?code=abc')).toBeNull();
  });
});
