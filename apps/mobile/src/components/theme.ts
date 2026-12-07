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
  readonly onPrimary: string;
  readonly danger: string;
  readonly warn: string;
  readonly inputBg: string;
}

export const light: Palette = {
  bg: '#f4f5f4',
  card: '#ffffff',
  text: '#16201a',
  muted: '#5f6b64',
  placeholder: '#9aa39e',
  border: '#d9ded9',
  primary: '#1f7a4d',
  onPrimary: '#ffffff',
  danger: '#b3261e',
  warn: '#8a5a00',
  inputBg: '#f4f5f4',
};

export const dark: Palette = {
  bg: '#101412',
  card: '#1a201c',
  text: '#e9eee9',
  muted: '#9aa59e',
  placeholder: '#58625c',
  border: '#2f3832',
  primary: '#4cc38a',
  onPrimary: '#06210f',
  danger: '#f2b8b5',
  warn: '#f0c36d',
  inputBg: '#101412',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = 12;
/** Minimum touch target, for one-handed use. */
export const TOUCH = 48;

export function useTheme(): Palette & { isDark: boolean } {
  const isDark = useColorScheme() === 'dark';
  return { ...(isDark ? dark : light), isDark };
}
