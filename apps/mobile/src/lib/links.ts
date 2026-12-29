import { WEB_BASE } from './config';

/**
 * Where in the app a website address leads: the links the app opens itself
 * (Universal Links / App Links, see app.config.ts) and the address a push
 * notification carries. A page the app has no screen for opens inside the
 * app's website view; another site's address is not the app's to open (null).
 * A workspace in the link (?org=) is kept, so the screen opens there.
 */
export function appRoute(input: string, web: string = WEB_BASE): string | null {
  let url: URL;
  try {
    url = new URL(input, web);
  } catch {
    return null;
  }
  // The website handing back a sign-in (lib/web-sign-in.ts reads it): no screen of its own.
  if (url.protocol === 'vertexconnect:' && url.host === 'auth') return null;
  // The app's own scheme already names a screen.
  if (url.protocol === 'vertexconnect:') return `/${url.host}${url.pathname}`.replace(/\/+$/, '') + url.search || '/';
  if (url.origin !== new URL(web).origin) return null;

  const path = url.pathname.replace(/\/+$/, '') || '/';
  const org = url.searchParams.get('org');
  const withOrg = (route: string) => (org ? `${route}?org=${encodeURIComponent(org)}` : route);

  const lead = url.searchParams.get('lead');
  if (path === '/leads' && lead) return withOrg(`/lead/${encodeURIComponent(lead)}`);
  if (path === '/leads' && !url.searchParams.get('view')) return withOrg('/leads');
  if (path === '/dashboard' || path === '/') return withOrg('/');
  if (path === '/notifications') return url.searchParams.get('settings') ? '/account/notifications' : '/notifications';
  if (path === '/cards') return url.searchParams.get('new') ? '/?new=1' : withOrg('/');
  if (path === '/leads' && url.searchParams.get('view') === 'tasks') return withOrg('/tasks');
  if (path === '/analytics') {
    const view = url.searchParams.get('view');
    return withOrg(view === 'cards' || view === 'chips' || view === 'team' || view === 'leads' ? `/stats/${view}` : '/stats');
  }
  const occasion = /^\/analytics\/events\/([^/]+)$/.exec(path);
  if (occasion) return withOrg(`/crm/occasion/${occasion[1]}`);
  if (path === '/follow-ups') return withOrg('/follow-ups');
  if (path === '/tags') return withOrg('/chips');
  if (path === '/team') {
    // A person, a team or one side of the page, as the website's own links name them.
    const to = new URLSearchParams([...url.searchParams].filter(([k]) => ['view', 'member', 'team', 'org'].includes(k)));
    return to.size ? `/team?${to}` : '/team';
  }
  if (path === '/integrations') {
    const to = new URLSearchParams([...url.searchParams].filter(([k]) => ['tab', 'connected', 'error', 'org'].includes(k)));
    return to.size ? `/company/integrations?${to}` : '/company/integrations';
  }
  if (path === '/workspace' && url.searchParams.get('section') === 'files') return withOrg('/company/files');
  if (path === '/workspace' && url.searchParams.get('section') === 'sso') return withOrg('/company/sso');
  if (path === '/workspace' && !url.searchParams.get('section')) return withOrg('/workspace');
  if (path === '/billing') return withOrg('/billing');
  if (path === '/account' || path === '/invitations' || path === '/help') return path;
  const help = /^\/help\/([^/]+)$/.exec(path);
  if (help) return `/help/${help[1]}`;
  const card = /^\/cards\/([^/]+)$/.exec(path);
  // A link to one part of the editor opens it there; to a card, the card.
  const tab = url.searchParams.get('tab');
  if (card && tab) return `/card/edit/${card[1]}?${new URLSearchParams({ open: tab, ...(org ? { org } : {}) })}`;
  if (card) return withOrg(`/card/${card[1]}`);
  const signature = /^\/cards\/([^/]+)\/signature$/.exec(path);
  if (signature) return withOrg(`/card/signature/${signature[1]}`);
  // Public pages are for visitors, in the browser.
  if (/^\/(c|t|tap|meet)(\/|$)/.test(path)) return null;
  return `/web?path=${encodeURIComponent(path + url.search)}`;
}
