// Tajada theme.
//
// DARK MODE (brief 11). There are two token maps — `lightColors` and
// `darkColors` — and the ACTIVE one flows through the `useTheme()` hook.
// Components must read `colors` from `useTheme()` and build their styles
// in component scope (`useMemo(() => makeStyles(colors), [colors])`) so
// they re-render on a theme switch. Module-scope `StyleSheet.create`
// captures colors at load and can't react — don't use it for themed
// styles.
//
// `colors` (static, = light) remains exported for the few surfaces that
// must stay light regardless of theme and as a safe default; new themed
// UI should use the hook. Type/spacing/radii are theme-agnostic.
//
// To retheme, edit the maps in src/brand/tajada.js, not here.

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import brand from '../brand';
import { getSettings, setThemeOverride as persistThemeOverride } from '../utils/settings';

export const lightColors = brand.colors;
export const darkColors = brand.colorsDark;

// Legacy/static export — the LIGHT map. Kept so anything that must stay
// light (or hasn't moved to the hook) has a stable reference.
export const colors = lightColors;

var ThemeContext = createContext({
  colors: lightColors,
  scheme: 'light',
  override: 'system',
  setOverride: function() {},
});

// Wraps the app. Resolves the active scheme from the device preference
// (useColorScheme) unless the user has set an explicit override, which is
// loaded from and persisted to tajada_settings.json. An explicit pick
// always wins over the system setting (same non-fighting rule as the
// language choice).
export function ThemeProvider({ children }) {
  var system = useColorScheme(); // 'light' | 'dark' | null
  var [override, setOverrideState] = useState('system');

  useEffect(function() {
    getSettings().then(function(cfg) {
      if (cfg && cfg.themeOverride) setOverrideState(cfg.themeOverride);
    });
  }, []);

  var setOverride = function(mode) {
    setOverrideState(mode);      // instant UI response
    persistThemeOverride(mode);  // fire-and-forget write
  };

  var scheme = override === 'system'
    ? (system === 'dark' ? 'dark' : 'light')
    : override;

  var value = useMemo(function() {
    return {
      colors: scheme === 'dark' ? darkColors : lightColors,
      scheme: scheme,
      override: override,
      setOverride: setOverride,
    };
  }, [scheme, override]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export const fonts = {
  regular: 'System',
  medium: 'System',
  semibold: 'System',
  mono: 'SpaceMono',
};

export const fontSizes = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  hero: 32,
};

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radii = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 100,
  card: 14,
};

export default {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  spacing,
  radii,
};
