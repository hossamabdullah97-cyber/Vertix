/** What the copied rules take from the website's lib/api.ts. */
import { API_BASE } from '@/lib/config';

export const API_URL = API_BASE;

/** The card's own page takes these from the server; the app builds them itself. */
export interface PublicCardAction {
  id: string;
  type: string;
  order: number;
  config: Record<string, unknown>;
}

export interface PublicPaymentLink {
  id: string;
  platform: string;
  displayName: string;
  url: string;
  description: string | null;
  order: number;
}
