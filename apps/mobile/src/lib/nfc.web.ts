/** The browser build (tests, screenshots) has no chips; `window.vertexChip` stands in for one held to the phone. */
export interface Chip {
  uid: string;
  url: string | null;
}
export type ChipProblem = 'cancelled' | 'read' | 'write';
export class ChipError extends Error {
  constructor(readonly problem: ChipProblem) {
    super(problem);
  }
}
interface Stand {
  next: () => Promise<Chip>;
  write?: (url: string) => Promise<void>;
}
const stand = () => (globalThis as unknown as { vertexChip?: Stand }).vertexChip;

export const nfcSupported = async () => !!stand();
export const nfcOn = async () => true;
export const openNfcSettings = async () => false;
export async function withChip<T>(_alert: string, work: (chip: Chip, write: (url: string) => Promise<void>, say: (text: string) => void) => Promise<T>, _closing?: string): Promise<T> {
  const chip = await stand()!
    .next()
    .catch(() => Promise.reject(new ChipError('read')));
  return work(chip, (url) => (stand()!.write?.(url) ?? Promise.resolve()).catch(() => Promise.reject(new ChipError('write'))), () => undefined);
}
export const cancelNfc = async () => undefined;
