import { Appearance, ColorSchemeName } from 'react-native';

export const palette = {
  navy: '#0B1F33',
  teal: '#0F766E',
  tealLight: '#CCFBF1',
  red: '#B42318',
  amber: '#B54708',
  green: '#157F3B',
};

export const lightTheme = {
  background: '#F4F7FA',
  surface: '#FFFFFF',
  text: '#132238',
  muted: '#5E6C7B',
  border: '#DCE4EC',
  primary: palette.teal,
  primarySoft: '#E8F7F5',
  danger: palette.red,
  dangerSoft: '#FEE4E2',
  warning: palette.amber,
  warningSoft: '#FEF0C7',
};

export const darkTheme = {
  background: '#091521',
  surface: '#112235',
  text: '#F2F6FA',
  muted: '#A9B7C6',
  border: '#294157',
  primary: '#2DD4BF',
  primarySoft: '#123E3A',
  danger: '#FDA29B',
  dangerSoft: '#4A2024',
  warning: '#FEC84B',
  warningSoft: '#443717',
};

export type Theme = typeof lightTheme;
export type ThemeMode = 'light' | 'dark' | 'system';

export function resolveTheme(mode: ThemeMode, colorScheme: ColorSchemeName | null): Theme {
  if (mode === 'system') {
    return colorScheme === 'dark' ? darkTheme : lightTheme;
  }
  return mode === 'dark' ? darkTheme : lightTheme;
}

export function getSystemTheme(): ColorSchemeName | null {
  return Appearance.getColorScheme();
}
