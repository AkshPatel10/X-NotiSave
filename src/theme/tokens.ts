import { Platform } from 'react-native';

export interface ColorPalette {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabBarBackground: string;
  tabBarBorder: string;
}

export const LightPalette: ColorPalette = {
  background: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EEF1F5',
  border: '#E3E7EE',
  borderStrong: '#CBD2DD',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  accent: '#1D4ED8',
  accentSoft: '#EBF2FF',
  accentText: '#FFFFFF',
  success: '#15803D',
  successSoft: '#EAF7EE',
  warning: '#B45309',
  warningSoft: '#FEF5E7',
  danger: '#B91C1C',
  dangerSoft: '#FDECEC',
  tabBarBackground: '#FFFFFF',
  tabBarBorder: '#E3E7EE',
};

export const DarkPalette: ColorPalette = {
  background: '#0B0D11',
  surface: '#131720',
  surfaceElevated: '#181D27',
  surfaceMuted: '#1E2430',
  border: '#232A36',
  borderStrong: '#343E4F',
  textPrimary: '#F1F5F9',
  textSecondary: '#A8B3C5',
  textMuted: '#7B879B',
  accent: '#60A5FA',
  accentSoft: '#17253D',
  accentText: '#081221',
  success: '#4ADE80',
  successSoft: '#11291B',
  warning: '#FBBF24',
  warningSoft: '#2A200D',
  danger: '#F87171',
  dangerSoft: '#2D1517',
  tabBarBackground: '#10141C',
  tabBarBorder: '#202633',
};

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const Typography = {
  screenTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700' as const,
    letterSpacing: -0.4,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  bodyMedium: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500' as const,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as const,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
  metricValue: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  mono: {
    fontFamily: Platform.select({
      android: 'monospace',
      ios: 'Menlo',
      default: 'monospace',
    }),
    fontSize: 12,
    lineHeight: 16,
  },
} as const;

