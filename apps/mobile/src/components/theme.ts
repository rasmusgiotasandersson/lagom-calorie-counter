import { useColorScheme } from 'react-native';

export interface Palette {
  readonly bg: string;
  readonly card: string;
  readonly text: string;
  readonly muted: string;
  /** Example text inside an empty field: fainter than any real text, so it never reads as filled in. */
  readonly placeholder: string;
  readonly border: string;
  readonly primary: string;
  /** The brand's marker highlight, also the part of a bar over the target. */
  readonly marker: string;
  /** The part of a bar over both the target and the energy need. */
  readonly overBoth: string;
  /** Brighter, lighter shades of the three, for the chosen day's stretch of a week's bar. */
  readonly primaryLit: string;
  readonly markerLit: string;
  readonly overBothLit: string;
  readonly onPrimary: string;
  readonly danger: string;
  readonly warn: string;
  readonly inputBg: string;
}

/** The Notebook identity: values from brand/tokens.ts (paper, ink, one beetroot colour). */
export const light: Palette = {
  bg: '#F5EFE3',
  card: '#FBF7EE',
  text: '#2B2723',
  muted: '#6A6153',
  placeholder: '#A59B88',
  border: '#DDD3C0',
  primary: '#1F5B5E',
  marker: '#E9B63D',
  overBoth: '#D4702F',
  primaryLit: '#45C4C0',
  markerLit: '#FFE38F',
  overBothLit: '#FFA766',
  onPrimary: '#FFF8EC',
  danger: '#A3261B',
  warn: '#8A5A00',
  inputBg: '#F5EFE3',
};

export const dark: Palette = {
  bg: '#1E1A17',
  card: '#28231F',
  text: '#F1E9DB',
  muted: '#B3A690',
  placeholder: '#6E6455',
  border: '#3C342C',
  primary: '#7FC0C0',
  marker: '#F2D27A',
  overBoth: '#E0834A',
  primaryLit: '#D6FFFB',
  markerLit: '#FFF6CC',
  overBothLit: '#FFC7A0',
  onPrimary: '#0A1E1F',
  danger: '#F08A7C',
  warn: '#E0B050',
  inputBg: '#1E1A17',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = 12;
/** Minimum touch target, for one-handed use. */
export const TOUCH = 48;

export function useTheme(): Palette & { isDark: boolean } {
  const isDark = useColorScheme() === 'dark';
  return { ...(isDark ? dark : light), isDark };
}
