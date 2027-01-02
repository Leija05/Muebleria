/**
 * Design Tokens — Fuente única de verdad para el sistema de diseño
 * Todos los valores están en unidades base (rem, px) para consistencia
 */

export const colors = {
  // Primary brand colors (terracota)
  primary: {
    50: '#fef3f0',
    100: '#fde8e1',
    200: '#fad0c3',
    300: '#f6ae90',
    400: '#f18159',
    500: '#e96034',
    600: '#dc4a23',
    700: '#b4532a',
    800: '#933e23',
    900: '#77331f',
    950: '#3f150d',
  },

  // Neutral grays
  neutral: {
    50: '#fafafa',
    100: '#f5f5f5',
    200: '#e5e5e5',
    300: '#d4d4d4',
    400: '#a3a3a3',
    500: '#737373',
    600: '#525252',
    700: '#404040',
    800: '#2e2a27',
    900: '#1c1a18',
    950: '#0e0d0c',
  },

  // Semantic colors
  success: {
    light: '#86efac',
    DEFAULT: '#22c55e',
    dark: '#166534',
    bg: '#f0fdf4',
    bgDark: '#052e16',
    border: '#bbf7d0',
    borderDark: '#14532d',
  },
  warning: {
    light: '#fde047',
    DEFAULT: '#eab308',
    dark: '#854d0e',
    bg: '#fefce8',
    bgDark: '#362606',
    border: '#fef08a',
    borderDark: '#713f12',
  },
  error: {
    light: '#fca5a5',
    DEFAULT: '#ef4444',
    dark: '#991b1b',
    bg: '#fef2f2',
    bgDark: '#450a0a',
    border: '#fecaca',
    borderDark: '#7f1d1d',
  },
  info: {
    light: '#93c5fd',
    DEFAULT: '#3b82f6',
    dark: '#1e40af',
    bg: '#eff6ff',
    bgDark: '#0c1a31',
    border: '#bfdbfe',
    borderDark: '#1e3a5f',
  },
} as const;

export const spacing = {
  0: '0',
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  7: '1.75rem',
  8: '2rem',
  9: '2.25rem',
  10: '2.5rem',
  11: '2.75rem',
  12: '3rem',
  14: '3.5rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
  28: '7rem',
  32: '8rem',
  36: '9rem',
  40: '10rem',
  44: '11rem',
  48: '12rem',
  52: '13rem',
  56: '14rem',
  60: '15rem',
  64: '16rem',
  72: '18rem',
  80: '20rem',
  96: '24rem',
} as const;

export const typography = {
  fontFamily: {
    sans: ['Inter', 'system-ui', 'sans-serif'],
    mono: ['JetBrains Mono', 'monospace'],
  },
  fontSize: {
    '2xs': ['0.625rem', { lineHeight: '0.875rem', letterSpacing: '0.02em' }],
    xs: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0.01em' }],
    sm: ['0.875rem', { lineHeight: '1.25rem', letterSpacing: '0' }],
    base: ['1rem', { lineHeight: '1.5rem', letterSpacing: '0' }],
    lg: ['1.125rem', { lineHeight: '1.75rem', letterSpacing: '0' }],
    xl: ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '0' }],
    '2xl': ['1.5rem', { lineHeight: '2rem', letterSpacing: '-0.01em' }],
    '3xl': ['1.875rem', { lineHeight: '2.25rem', letterSpacing: '-0.02em' }],
    '4xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.02em' }],
  },
  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const borderRadius = {
  none: '0',
  sm: '0.25rem',
  DEFAULT: '0.375rem',
  md: '0.5rem',
  lg: '0.75rem',
  xl: '1rem',
  '2xl': '1.5rem',
  full: '9999px',
} as const;

export const shadows = {
  xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
  DEFAULT: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  md: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  lg: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  xl: '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  inner: 'inset 0 2px 4px 0 rgb(0 0 0 / 0.05)',
  focus: '0 0 0 3px rgb(180 83 42 / 0.4)',
  'focus-dark': '0 0 0 3px rgb(244 112 32 / 0.4)',
} as const;

export const transitions = {
  duration: {
    '0': '0ms',
    '75': '75ms',
    '100': '100ms',
    '150': '150ms',
    '200': '200ms',
    '300': '300ms',
    '500': '500ms',
    '700': '700ms',
    '1000': '1000ms',
  },
  timing: {
    DEFAULT: 'cubic-bezier(0.4, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    'in-out': 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
} as const;

export const zIndex = {
  hide: -1,
  base: 0,
  dropdown: 1000,
  sticky: 1100,
  modal: 1200,
  popover: 1300,
  tooltip: 1400,
  toast: 1500,
} as const;

export const breakpoints = {
  xs: '320px',
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
  '3xl': '1920px',
} as const;

export const layout = {
  sidebar: {
    width: '16rem',      // 256px
    widthCollapsed: '4rem', // 64px
    mobileWidth: '18rem',   // 288px
  },
  header: {
    height: '4rem',      // 64px
    heightMobile: '3.5rem', // 56px
  },
  container: {
    maxWidth: '80rem',   // 1280px
    padding: '1.5rem',   // 24px
  },
} as const;

export type ColorScale = keyof typeof colors.primary;
export type SpacingScale = keyof typeof spacing;
export type FontSizeScale = keyof typeof typography.fontSize;
export type BorderRadiusScale = keyof typeof borderRadius;
export type ShadowScale = keyof typeof shadows;
export type ZIndexScale = keyof typeof zIndex;
export type BreakpointScale = keyof typeof breakpoints;