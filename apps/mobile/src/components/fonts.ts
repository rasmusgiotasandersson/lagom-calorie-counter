import { StyleSheet, Text, type TextStyle } from 'react-native';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { HankenGrotesk_400Regular, HankenGrotesk_600SemiBold, HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk';

/** The font files to load before the first screen. */
export const fontFiles = { Fraunces_600SemiBold, HankenGrotesk_400Regular, HankenGrotesk_600SemiBold, HankenGrotesk_700Bold };

/** Headings and figures (large text) are set in Fraunces, everything else in Hanken Grotesk. */
export function familyFor(style: TextStyle): string {
  const size = typeof style.fontSize === 'number' ? style.fontSize : 16;
  if (size >= 22) return 'Fraunces_600SemiBold';
  const w = String(style.fontWeight ?? '400');
  if (w === '700' || w === '800' || w === '900' || w === 'bold') return 'HankenGrotesk_700Bold';
  if (w === '500' || w === '600') return 'HankenGrotesk_600SemiBold';
  return 'HankenGrotesk_400Regular';
}

let patched = false;

/**
 * Makes every <Text> use the brand fonts without touching each screen: the family follows the size and weight
 * the screen already asks for, and the weight is then left to the font file (Android ignores a weight on a custom family).
 */
export function applyBrandFonts(): void {
  if (patched) return;
  patched = true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T = Text as any;
  const original = T.render;
  T.render = function render(this: unknown, props: { style?: unknown }, ref: unknown) {
    const flat = (StyleSheet.flatten(props.style as never) ?? {}) as TextStyle;
    const style = [props.style, { fontFamily: familyFor(flat), fontWeight: 'normal' as const }];
    return original.call(this, { ...props, style }, ref);
  };
}
