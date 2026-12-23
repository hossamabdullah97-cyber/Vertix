/** What the copied rules take from the website's lib/client.ts. */
export interface CardAction {
  id: string;
  type: string;
  order: number;
  isActive: boolean;
  config: Record<string, unknown>;
}

export type { Me } from '@/lib/session';
