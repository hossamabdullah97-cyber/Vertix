import { useColorScheme } from 'react-native';

/**
 * The website's phone look (apps/web/app/globals.css) as colours React Native
 * takes: a white page, soft grey tiles on it with no outline, ink and one blue.
 */
const light = {
  canvas: '#FFFFFF',
  /** A tile, a field, a quiet button on the page. */
  surface: '#F3F4F6',
  /** Pressed, or a mark on a tile. */
  elevated: '#E6E8EC',
  ink: '#14171C',
  muted: '#4B525C',
  faint: '#626973',
  line: '#E6E8EC',
  lineStrong: '#D5D9DF',
  accent: '#1557E6',
  accentText: '#1557E6',
  accentSoft: 'rgba(21, 87, 230, 0.09)',
  onAccent: '#FFFFFF',
  success: '#0B7A53',
  successSoft: '#E1F5EE',
  warning: '#9A4A07',
  warningSoft: '#FDEBDD',
  danger: '#C2261B',
  dangerSoft: '#FDECEA',
  whatsapp: '#14803F',
};

const dark: typeof light = {
  canvas: '#0D0E12',
  surface: '#1B1C22',
  elevated: '#272931',
  ink: '#EDEEF3',
  muted: '#A3A7B0',
  faint: '#8B909B',
  line: '#272931',
  lineStrong: '#33363F',
  accent: '#2F63F0',
  accentText: '#7AA0FA',
  accentSoft: 'rgba(58, 108, 242, 0.18)',
  onAccent: '#FFFFFF',
  success: '#4CC38A',
  successSoft: '#13261C',
  warning: '#E3A24A',
  warningSoft: '#2A2114',
  danger: '#F07A6E',
  dangerSoft: '#2E1716',
  whatsapp: '#1C8A49',
};

export type Colors = typeof light;
export const palettes = { light, dark };

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

/** One drawing for both scripts, Readex Pro, as on the website. */
export const fonts = {
  regular: 'ReadexPro_400Regular',
  medium: 'ReadexPro_500Medium',
  semibold: 'ReadexPro_600SemiBold',
  bold: 'ReadexPro_600SemiBold',
};

export const radius = { sm: 10, md: 15, lg: 22, xl: 28, pill: 999 };
export const space = (n: number) => n * 4;
