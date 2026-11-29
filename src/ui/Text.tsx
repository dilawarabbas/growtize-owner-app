import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { colors, fonts, tone as tones, type Tone } from './theme';

type Variant = 'h1' | 'h2' | 'title' | 'kpi' | 'kpiL' | 'body' | 'sm' | 'xs' | 'eyebrow';

const variants: Record<Variant, TextStyle> = {
  h1: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.fg },
  h2: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.fg },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: colors.fg },
  kpi: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.fg, fontVariant: ['tabular-nums'] },
  kpiL: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.fg, fontVariant: ['tabular-nums'] },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.fg },
  sm: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.fg },
  xs: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.fg },
  eyebrow: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.muted, letterSpacing: 0.2 },
};

export type TProps = TextProps & {
  v?: Variant;
  /** muted grey text */
  muted?: boolean;
  /** semantic colour */
  tone?: Tone;
  /** semibold */
  b?: boolean;
  color?: string;
  center?: boolean;
  num?: boolean;
};

/** All text in the app goes through this, so the fonts and colours stay consistent. */
export function T({ v = 'body', muted, tone, b, color, center, num, style, ...rest }: TProps) {
  const s: TextStyle[] = [variants[v]];
  if (b) s.push({ fontFamily: fonts.semibold });
  if (muted) s.push({ color: colors.muted });
  if (tone) s.push({ color: tones[tone].fg });
  if (color) s.push({ color });
  if (center) s.push({ textAlign: 'center' });
  if (num) s.push({ fontVariant: ['tabular-nums'] });
  return <RNText {...rest} style={[...s, style]} />;
}
