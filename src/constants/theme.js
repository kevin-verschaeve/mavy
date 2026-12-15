/**
 * Mavy Design System - "Clair & calme"
 *
 * Direction artistique:
 * - Fond clair, un seul accent (vert-bleu)
 * - Aplats plutôt que dégradés, ombres très discrètes
 * - Grands titres, listes groupées en cartes blanches bordées
 * - La couleur est réservée à l'urgence des rappels
 */

// Palette de couleurs principale
export const colors = {
  // Couleur primaire : un seul accent, vert-bleu profond
  primary: '#0f766e',
  primaryLight: '#ccfbf1',
  primaryDark: '#115e59',
  primaryGradientStart: '#0f766e',
  primaryGradientEnd: '#0f766e',

  // Accent secondaire (rarement utilisé)
  accent: '#c2410c',
  accentLight: '#ffedd5',
  accentDark: '#9a3412',
  accentGradientStart: '#c2410c',
  accentGradientEnd: '#c2410c',

  // Succès
  success: '#16a34a',
  successLight: '#dcfce7',
  successDark: '#15803d',

  // Danger
  danger: '#dc2626',
  dangerLight: '#fee2e2',
  dangerDark: '#b91c1c',

  // Warning
  warning: '#d97706',
  warningLight: '#fef3c7',

  // Neutres (gris légèrement chaud). Les noms sont conservés pour ne pas
  // toucher aux écrans qui les utilisent.
  warmGray50: '#fafaf9',
  warmGray100: '#f1f1ef',
  warmGray200: '#e7e7e4',
  warmGray300: '#d4d4d0',
  warmGray400: '#a1a1aa',
  warmGray500: '#71717a',
  warmGray600: '#52525b',
  warmGray700: '#3f3f46',
  warmGray800: '#27272a',
  warmGray900: '#18181b',

  // Couleurs de fond
  background: '#f7f7f5',
  backgroundSecondary: '#ececea',
  surface: '#ffffff',
  surfaceElevated: '#ffffff',

  // En-tête clair, fondu dans le fond de l'écran
  headerBackground: '#f7f7f5',
  headerText: '#18181b',

  // Couleurs de texte
  textPrimary: '#18181b',
  textSecondary: '#52525b',
  textMuted: '#71717a',
  textInverse: '#ffffff',
  textOnPrimary: '#ffffff',

  // Bordures
  border: '#e4e4e7',
  borderLight: '#f1f1ef',
  borderFocus: '#0f766e',

  // Overlays
  overlay: 'rgba(24, 24, 27, 0.45)',
  overlayLight: 'rgba(24, 24, 27, 0.08)',
};

/**
 * Couleurs de statut des rappels.
 *
 * La couleur porte l'information d'urgence : elle pilote la pastille, le
 * bouton d'enregistrement et le texte de l'échéance sur chaque carte.
 * `tint` est un fond très clair, lisible derrière du texte `text`.
 */
export const statusColors = {
  overdue: {
    main: '#dc2626',
    tint: '#fef2f2',
    text: '#b91c1c',
  },
  warning: {
    main: '#d97706',
    tint: '#fffbeb',
    text: '#b45309',
  },
  ok: {
    main: '#16a34a',
    tint: '#f0fdf4',
    text: '#15803d',
  },
  neutral: {
    main: '#a1a1aa',
    tint: '#fafafa',
    text: '#52525b',
  },
};

// Dégradés : le design est plat, les « dégradés » sont des aplats.
// Les clés sont conservées pour les composants qui utilisent LinearGradient.
export const gradients = {
  primary: ['#0f766e', '#0f766e'],
  accent: ['#c2410c', '#c2410c'],
  sunset: ['#c2410c', '#dc2626'],
  ocean: ['#2563eb', '#2563eb'],
  forest: ['#16a34a', '#16a34a'],
  night: ['#18181b', '#3f3f46'],
  card: ['#ffffff', '#ffffff'],
};

// Couleurs pour les catégories (palette variée)
export const categoryColors = [
  '#2563eb', // Bleu
  '#c2410c', // Orange
  '#7c3aed', // Violet
  '#be123c', // Rose
  '#15803d', // Vert
  '#a16207', // Ocre
  '#0e7490', // Cyan
  '#4f46e5', // Indigo
  '#be185d', // Framboise
  '#0f766e', // Teal
];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
};

export const typography = {
  sizes: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 17,
    xl: 20,
    xxl: 24,
    xxxl: 32,
    display: 40,
  },
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    heavy: '800',
  },
  // Line heights pour meilleure lisibilité
  lineHeights: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },
};

export const borderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
};

export const touchTargets = {
  minimum: 44,
  comfortable: 48,
  large: 56,
  xlarge: 64,
};

// Ombres discrètes et neutres : le relief vient surtout des bordures
export const shadows = {
  sm: {
    elevation: 1,
    shadowColor: '#18181b',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
  },
  md: {
    elevation: 2,
    shadowColor: '#18181b',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  lg: {
    elevation: 6,
    shadowColor: '#18181b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  xl: {
    elevation: 12,
    shadowColor: '#18181b',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 28,
  },
  primary: {
    elevation: 0,
    shadowColor: '#0f766e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
  accent: {
    elevation: 0,
    shadowColor: '#c2410c',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
  },
};

// Animations timing
export const animation = {
  fast: 150,
  normal: 250,
  slow: 400,
};

export default {
  colors,
  gradients,
  statusColors,
  categoryColors,
  spacing,
  typography,
  borderRadius,
  touchTargets,
  shadows,
  animation,
};
