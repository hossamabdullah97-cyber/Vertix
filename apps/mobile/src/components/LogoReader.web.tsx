import type { ReactElement } from 'react';
import type { LogoRead } from './LogoReader';
import { LOGO_SCRIPT } from '@/web/logo-script';

type Code = { logoColors: (src: string) => Promise<string[]>; logoMark: (src: string) => Promise<File | null> };

/** The browser build has a canvas of its own: the same code runs here. */
export function useLogoReader(): { read: (src: string, mark?: boolean) => Promise<LogoRead>; reader: ReactElement | null } {
  return { read, reader: null };
}

async function read(src: string, mark = false): Promise<LogoRead> {
  if (!src) return { colors: [], mark: null };
  const code = new Function(`${LOGO_SCRIPT}; return { logoColors, logoMark };`)() as Code;
  const colors = await code.logoColors(src);
  const file = mark ? await code.logoMark(src) : null;
  return { colors, mark: file ? URL.createObjectURL(file) : null };
}
