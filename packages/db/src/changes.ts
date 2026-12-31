import { ADMIN_ORG } from './scope';
import { getTenantContext } from './tenant-context';

/**
 * When something a visitor can see was last written by this process: a card,
 * what is on it, the chip that opens it, or its workspace. A copy kept in
 * memory of any of these is good only if it was read after that
 * (apps/api/src/common/kept.ts). Everything else (events, leads, sessions)
 * changes nothing a visitor sees, and is not noted.
 *
 * Raw SQL does not pass here: one that writes to these tables has to call
 * `noteChange` itself (apps/api/src/common/kept.spec.ts looks for them).
 */
export const SEEN_MODELS = new Set(['Organization', 'Card', 'CardSection', 'CardAction', 'CardVariant', 'PaymentLink', 'NfcTag']);

export const READS = /^(find|count|aggregate|groupBy)/;
const byOrg = new Map<string, number>();
/** Written outside any workspace's request (the platform's admin, a background sweep): it could be anyone's. */
let anyone = 0;

export function noteChange(orgId: string | undefined, at = Date.now()): void {
  if (orgId) byOrg.set(orgId, at);
  else anyone = at;
}

/** When this workspace's visible things were last written, as far as this process knows; 0 for never. */
export const changedAt = (orgId: string): number => Math.max(anyone, byOrg.get(orgId) ?? 0);

/** Notes a write once it is asked for and again once it is done. */
export async function noting<T>(model: string | undefined, operation: string, run: () => Promise<T>): Promise<T> {
  if (!model || !SEEN_MODELS.has(model) || READS.test(operation)) return run();
  // The platform's admin works across workspaces, under a stand-in one.
  const org = getTenantContext()?.orgId;
  const of = org === ADMIN_ORG ? undefined : org;
  noteChange(of);
  try {
    return await run();
  } finally {
    noteChange(of);
  }
}
