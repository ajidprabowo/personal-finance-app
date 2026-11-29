export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeTokenPalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  success: string;
  warning: string;
  danger: string;
}

/**
 * Centralized theme configuration mapped to CSS custom properties in app/globals.css.
 */
export const THEME_TOKENS: Record<'light' | 'dark', ThemeTokenPalette> = {
  light: {
    primary: '#2563EB',
    secondary: '#5676A9',
    accent: '#0F9D91',
    background: '#F3F6FB',
    surface: '#FFFFFF',
    surfaceMuted: '#F7F9FC',
    textPrimary: '#142033',
    textSecondary: '#65748A',
    border: '#E1E7F0',
    success: '#16A88A',
    warning: '#E79A32',
    danger: '#E45A68',
  },
  dark: {
    primary: '#4C8DFF',
    secondary: '#84A8E5',
    accent: '#35C4B2',
    background: '#090F1C',
    surface: '#101A2A',
    surfaceMuted: '#152237',
    textPrimary: '#F1F5FB',
    textSecondary: '#9BAAC0',
    border: '#26354B',
    success: '#43D0AA',
    warning: '#F2B45B',
    danger: '#FF7882',
  },
};

export const THEME_OPTIONS: { value: ThemeMode; label: string; description: string }[] = [
  {
    value: 'light',
    label: 'Light Mode',
    description: 'Clean daylight palette with crisp white surfaces.',
  },
  {
    value: 'dark',
    label: 'Dark Mode',
    description: 'Premium deep navy surfaces with crisp blue and teal accents.',
  },
  {
    value: 'system',
    label: 'System Default',
    description: 'Automatically matches your operating system appearance.',
  },
];
