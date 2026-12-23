import { authFetch, getActiveOrgId } from '@/lib/client';
import { OPEN_LEAD_EVENT } from '@/lib/events';
import { linkOf, type Notif } from '@/lib/notifications';
import { openWorkspace } from '@/lib/switch';

export * from '@/lib/notifications';

/** Unread per workspace (by id), as the bell last counted them; the switcher shows them. */
export const UNREAD_BY_WORKSPACE = 'vertex:unread-by-workspace';
let unreadByWorkspace: Record<string, number> = {};
export const lastUnreadByWorkspace = () => unreadByWorkspace;
export function announceUnreadByWorkspace(next: Record<string, number> | undefined) {
  unreadByWorkspace = next ?? {};
  window.dispatchEvent(new CustomEvent(UNREAD_BY_WORKSPACE, { detail: unreadByWorkspace }));
}

/** Fired after a notification is read or archived, so the bell recounts. */
export const NOTIFS_CHANGED = 'vertex:notifications-changed';
export const announceChange = () => window.dispatchEvent(new Event(NOTIFS_CHANGED));

export function markRead(n: Notif, read = true) {
  return authFetch(`/notifications/${n.id}/${read ? 'read' : 'unread'}`, { method: 'PATCH' }).then(announceChange);
}

/**
 * Opens what a notification is about. One from another workspace switches to
 * it first, since the page it links to shows the active workspace only.
 */
export function openNotification(n: Notif, navigate: (href: string) => void) {
  if (!n.readAt) markRead(n).catch(() => {});
  const href = linkOf(n);
  if (!href) return;
  if (n.orgId && n.orgId !== getActiveOrgId()) {
    openWorkspace(n.orgId, null, href);
    return;
  }
  navigate(href);
  // The Leads page reads ?lead only when it mounts; if it is already open,
  // ask it directly.
  const lead = new URL(href, window.location.origin).searchParams.get('lead');
  if (lead) window.dispatchEvent(new CustomEvent(OPEN_LEAD_EVENT, { detail: lead }));
}
