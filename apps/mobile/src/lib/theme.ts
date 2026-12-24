import { useColorScheme } from 'react-native';

/**
 * The app's look: whoever a page is about fills its top, in their photo or
 * their card's colour, and white sheets stand over a soft page. Ink for the one
 * thing to do, blue for what is chosen and for the code that is always at hand.
 */
const light = {
  /** The page itself. */
  page: '#F3F5F9',
  /** A sheet or a control standing on the page. */
  surface: '#FFFFFF',
  /** What floats over the page. */
  bar: '#FFFFFF',
  /** A field, a quiet button, a mark's ground: on a white sheet. */
  canvas: '#F1F4F9',
  /** Pressed, or a track. */
  elevated: '#E4E9F1',
  ink: '#0B0F19',
  muted: '#545D6C',
  faint: '#667080',
  line: '#E9EDF3',
  lineStrong: '#CFD6E0',
  /** The one thing to do on a page, and the words on it. */
  main: '#0B0F19',
  onMain: '#FFFFFF',
  accent: '#1557E6',
  accentText: '#1557E6',
  accentSoft: '#E8EEFF',
  onAccent: '#FFFFFF',
  success: '#0B7A53',
  successSoft: '#DFF5EA',
  warning: '#9A4A07',
  warningSoft: '#FFF0DF',
  danger: '#C2261B',
  dangerSoft: '#FFE9E4',
  whatsapp: '#12813E',
  hot: '#C2391B',
  hotSoft: '#FFE9E4',
  warm: '#9A5200',
  warmSoft: '#FFF0DF',
  cold: '#48566E',
  coldSoft: '#E9EDF3',
  /** The blue of a page that is nobody's, the same by day and by night. */
  brand: '#1557E6',
  /** A count that wants attention: white is read on it by day and by night. */
  badge: '#C2261B',
};

const dark: typeof light = {
  page: '#0A0C11',
  surface: '#141822',
  bar: '#262C39',
  canvas: '#1F2430',
  elevated: '#2A303D',
  ink: '#F4F6FA',
  muted: '#A6AEBC',
  faint: '#8D95A4',
  line: '#222834',
  lineStrong: '#3A4252',
  main: '#FFFFFF',
  onMain: '#0A0C11',
  accent: '#2F63F0',
  accentText: '#86ABFF',
  accentSoft: '#1B2747',
  onAccent: '#FFFFFF',
  success: '#4CC38A',
  successSoft: '#13291F',
  warning: '#F0AE5C',
  warningSoft: '#2E2313',
  danger: '#FF8A7C',
  dangerSoft: '#331A18',
  whatsapp: '#1C8A49',
  hot: '#FF9B7A',
  hotSoft: '#3A1D15',
  warm: '#FFBE6B',
  warmSoft: '#33260F',
  cold: '#A9B7CF',
  coldSoft: '#232B38',
  brand: '#1557E6',
  badge: '#C2261B',
};

/** Marks told apart by colour: [ink, ground] by day, then by night. */
const TINTS = {
  blue: ['#1557E6', '#E8EEFF', '#86ABFF', '#1B2747'],
  violet: ['#5B3FD0', '#EFEAFF', '#B9A5FF', '#272047'],
  teal: ['#0B6E63', '#E0F5F2', '#5FE0C4', '#12302C'],
  amber: ['#A85706', '#FFF0DF', '#FFBE6B', '#33260F'],
  red: ['#C2391B', '#FFE9E4', '#FF9B7A', '#3A1D15'],
  green: ['#13803D', '#E2F7EA', '#5BD48A', '#14301F'],
  grey: ['#3D4656', '#EDF0F5', '#C3CAD6', '#252B37'],
} as const;
export type Tint = keyof typeof TINTS;
export function useTint() {
  const night = useColorScheme() === 'dark';
  return (t: Tint) => ({ ink: TINTS[t][night ? 2 : 0], soft: TINTS[t][night ? 3 : 1] });
}

export type Colors = typeof light;
export const palettes = { light, dark };

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

/** IBM Plex Sans Arabic: one drawing for both scripts, close and even, with a true bold. */
export const fonts = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
};

/** How a sheet stands off the page: near and soft by day, by its colour alone at night. */
export function useShadow(): string | undefined {
  return useColorScheme() === 'dark' ? undefined : '0 1px 2px rgba(11, 20, 50, 0.04), 0 10px 24px -18px rgba(11, 20, 50, 0.28)';
}
/** Something floating over the page, by day and by night. */
export const FLOAT = '0 14px 34px -10px rgba(11, 20, 50, 0.32), 0 0 0 0.5px rgba(11, 20, 50, 0.08)';

export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 };
export const space = (n: number) => n * 4;
