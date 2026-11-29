/**
 * Growtize Pulse design tokens: the light theme from the design canvas (Growtize green as the accent).
 * Colours are checked for 4.5:1 contrast on their usual backgrounds.
 */
export const colors = {
  bg: '#F7F9F7',
  surface: '#FFFFFF',
  surface2: '#F3F6F3',
  sunk: '#EEF1ED',
  line: '#E6EAE5',
  line2: '#C9D2CB',
  fg: '#14201B',
  fg2: '#34423B',
  muted: '#4F5D56',
  faint: '#7C8983',
  accent: '#1D6A50',
  accentDark: '#155540',
  accentFg: '#FFFFFF',
  accentSoft: '#D3EBDF',
  accentSofter: '#EEF7F2',
  accentLine: '#CFE5D8',
  onAccentSoft: '#0F3D2E',
  turmeric: '#C98A12',
  ok: '#17794F',
  okSoft: '#E1F3E9',
  warn: '#9A5B00',
  warnSoft: '#FCF0DA',
  warnSofter: '#FDF6E8',
  warnLine: '#F1DDB0',
  bad: '#B42F2F',
  badSoft: '#FBE6E4',
  badSofter: '#FDF1EF',
  badLine: '#F2CFCA',
  info: '#22609E',
  infoSoft: '#E4EEF8',
  scrim: 'rgba(20,32,27,0.42)',
  chartPrev: '#C5DCCF',
  viz: { website: '#1D6A50', phone: '#2A78D6', whatsapp: '#C98A12', agent: '#8E5BC9', returned: '#EB6834', unknown: '#B8C2BC' },
} as const;

export type Tone = 'ok' | 'bad' | 'warn' | 'info' | 'muted';

export const tone: Record<Tone, { fg: string; bg: string }> = {
  ok: { fg: colors.ok, bg: colors.okSoft },
  bad: { fg: colors.bad, bg: colors.badSoft },
  warn: { fg: colors.warn, bg: colors.warnSoft },
  info: { fg: colors.info, bg: colors.infoSoft },
  muted: { fg: colors.fg2, bg: colors.sunk },
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999, sheet: 28 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'InstrumentSans_600SemiBold',
} as const;

/** The smallest touch target (Android guidance: 48dp). */
export const TOUCH = 48;
