import { useColorScheme } from 'react-native';

/**
 * The app's look: a white page, small quiet words, room instead of boxes, and one
 * strong blue kept for what is pressed; warmth has its own three colours, the same wherever a person is shown.
 */
const light = {
  /** The page itself: clean, so what stands on it is what is seen. */
  page: '#FFFFFF',
  /** A field, a quiet button, a mark's ground: on the page and on a card alike. */
  canvas: '#F4F5F7',
  /** The soft ground of the one or two things on a page worth stopping at. */
  soft: '#F7F8FA',
  surface: '#FFFFFF',
  /** Pressed, or a mark on a card. */
  elevated: '#E6E8EC',
  ink: '#10141C',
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
  whatsapp: '#12813E',
  hot: '#C4281C',
  hotSoft: '#FDE8E5',
  warm: '#9A5200',
  warmSoft: '#FFF0D9',
  cold: '#48566E',
  coldSoft: '#E9EDF3',
  /** The blue a screen opens with, the same by day and by night. */
  brand: '#1557E6',
  /** A count that wants attention: white is read on it by day and by night. */
  badge: '#C2261B',
};

const dark: typeof light = {
  page: '#0B0D12',
  canvas: '#1C2029',
  soft: '#14171F',
  surface: '#12151B',
  elevated: '#262B36',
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
  hot: '#FF9184',
  hotSoft: '#3D1C19',
  warm: '#FFBE6B',
  warmSoft: '#38280F',
  cold: '#A9B7CF',
  coldSoft: '#232B38',
  brand: '#1557E6',
  badge: '#C2261B',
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

/** The hairline a card is drawn with. */
export function useShadow(): string {
  return useColorScheme() === 'dark' ? '0 0 0 1px #272931' : '0 0 0 1px #E6E8EC';
}

export const radius = { sm: 10, md: 14, lg: 22, xl: 28, pill: 999 };
export const space = (n: number) => n * 4;
