import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useReduceMotion } from '@/motion/useReduceMotion';
import { useSettings } from '@/settings/SettingsProvider';

import { resolveTheme, writingStyle, type TextStyleToken, type Theme } from './tokens';

interface ThemeContextValue extends Theme {
  /** The writing face at the owner's chosen text size. */
  writing: TextStyleToken;
  /** The OS asks for less motion: no movement, only brief fades. */
  reduceMotion: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const system = useColorScheme();
  const reduceMotion = useReduceMotion();

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...resolveTheme(settings.theme, system),
      writing: writingStyle(settings.textSize),
      reduceMotion,
    }),
    [settings.theme, settings.textSize, system, reduceMotion],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
