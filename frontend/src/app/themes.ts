/**
 * Colour themes. A theme sets the neutral colours of the app (window,
 * panels, text, lines) and suggests an accent; every other token is derived
 * from these few colours, so adding a theme is adding one entry here (and
 * its native window colours in src/window_theme.go).
 *
 * The « verk » themes are the hand-tuned tokens of styles.css: applying
 * them just removes the overrides.
 */
export interface ThemeColors {
  /** Window background, behind the sidebar and around the panels. */
  chrome: string;
  /** Panels. */
  bg: string;
  /** Cards, menus, popovers. */
  surface: string;
  surfaceSoft: string;
  surfaceMuted: string;
  line: string;
  lineStrong: string;
  text: string;
  textSoft: string;
  muted: string;
  muted2: string;
  accent: string;
  danger: string;
  success: string;
}

export interface Theme {
  id: string;
  label: string;
  dark: boolean;
  colors: ThemeColors;
}

export const DEFAULT_LIGHT_THEME = 'verk-light';
export const DEFAULT_DARK_THEME = 'verk-dark';

export const THEME_LIST: Theme[] = [
  // ——— Light ———
  {
    id: 'verk-light',
    label: 'Verk',
    dark: false,
    colors: {
      chrome: '#f2f2f1', bg: '#ffffff', surface: '#ffffff', surfaceSoft: '#f7f7f6', surfaceMuted: '#f0f0ef',
      line: '#ececea', lineStrong: '#dededb', text: '#1f1e22', textSoft: '#4d4b53', muted: '#88868e', muted2: '#b2b0b6',
      accent: '#7b6cf0', danger: '#c6546c', success: '#3d9873',
    },
  },
  {
    id: 'overdrive-light',
    label: 'Overdrive',
    dark: false,
    colors: {
      chrome: '#e9eaec', bg: '#ffffff', surface: '#ffffff', surfaceSoft: '#f6f7f8', surfaceMuted: '#eef0f2',
      line: '#e1e4e8', lineStrong: '#c9cdd4', text: '#2b2f36', textSoft: '#484e58', muted: '#5c6470', muted2: '#9aa0a9',
      accent: '#5d866c', danger: '#b52d38', success: '#176d3c',
    },
  },
  {
    id: 'nord-light',
    label: 'Nord clair',
    dark: false,
    colors: {
      chrome: '#e5e9f0', bg: '#f4f6f9', surface: '#ffffff', surfaceSoft: '#eceff4', surfaceMuted: '#e5e9f0',
      line: '#dde2ea', lineStrong: '#c9d0dc', text: '#2e3440', textSoft: '#3b4252', muted: '#69738a', muted2: '#a3acbd',
      accent: '#5e81ac', danger: '#bf616a', success: '#5f8a4c',
    },
  },
  {
    id: 'discord-light',
    label: 'Discord clair',
    dark: false,
    colors: {
      chrome: '#e3e5e8', bg: '#ffffff', surface: '#ffffff', surfaceSoft: '#f2f3f5', surfaceMuted: '#ebedef',
      line: '#e6e7ea', lineStrong: '#d4d7dc', text: '#060607', textSoft: '#313338', muted: '#5c5e66', muted2: '#949ba4',
      accent: '#5865f2', danger: '#da373c', success: '#248046',
    },
  },
  {
    id: 'github-light',
    label: 'GitHub clair',
    dark: false,
    colors: {
      chrome: '#f6f8fa', bg: '#ffffff', surface: '#ffffff', surfaceSoft: '#f6f8fa', surfaceMuted: '#eff2f5',
      line: '#e4e8ec', lineStrong: '#d0d7de', text: '#1f2328', textSoft: '#424a53', muted: '#656d76', muted2: '#a0a8b1',
      accent: '#0969da', danger: '#cf222e', success: '#1a7f37',
    },
  },
  {
    id: 'latte',
    label: 'Catppuccin Latte',
    dark: false,
    colors: {
      chrome: '#e6e9ef', bg: '#eff1f5', surface: '#f8f9fb', surfaceSoft: '#e9ecf2', surfaceMuted: '#e1e4ea',
      line: '#dce0e8', lineStrong: '#ccd0da', text: '#4c4f69', textSoft: '#5c5f77', muted: '#7c7f93', muted2: '#acb0be',
      accent: '#8839ef', danger: '#d20f39', success: '#40a02b',
    },
  },
  {
    id: 'solarized-light',
    label: 'Solarized clair',
    dark: false,
    colors: {
      chrome: '#eee8d5', bg: '#fdf6e3', surface: '#fffbf0', surfaceSoft: '#f7f0dc', surfaceMuted: '#f0e9d6',
      line: '#e8e1cc', lineStrong: '#d9d2bc', text: '#073642', textSoft: '#586e75', muted: '#7d8c8f', muted2: '#a9b3b0',
      accent: '#268bd2', danger: '#dc322f', success: '#859900',
    },
  },

  // ——— Dark ———
  {
    id: 'verk-dark',
    label: 'Verk',
    dark: true,
    colors: {
      chrome: '#141417', bg: '#1c1c20', surface: '#232227', surfaceSoft: '#28272d', surfaceMuted: '#2f2e35',
      line: '#34323a', lineStrong: '#413f48', text: '#ecebef', textSoft: '#c5c2ca', muted: '#918e98', muted2: '#67646e',
      accent: '#7b6cf0', danger: '#ee8499', success: '#62c49a',
    },
  },
  {
    id: 'overdrive-dark',
    label: 'Overdrive',
    dark: true,
    colors: {
      chrome: '#0b0c0f', bg: '#16181d', surface: '#1c1f25', surfaceSoft: '#1a1d22', surfaceMuted: '#23272e',
      line: '#2a2e36', lineStrong: '#3a3f49', text: '#e1e3e8', textSoft: '#b9bec6', muted: '#8b919c', muted2: '#6e7582',
      accent: '#d96868', danger: '#f0626d', success: '#4cc47f',
    },
  },
  {
    id: 'nord',
    label: 'Nord',
    dark: true,
    colors: {
      chrome: '#242933', bg: '#2e3440', surface: '#353c4a', surfaceSoft: '#323846', surfaceMuted: '#3b4252',
      line: '#3b4252', lineStrong: '#4c566a', text: '#eceff4', textSoft: '#d8dee9', muted: '#9aa3b5', muted2: '#616e88',
      accent: '#88c0d0', danger: '#bf616a', success: '#a3be8c',
    },
  },
  {
    id: 'discord',
    label: 'Discord',
    dark: true,
    colors: {
      chrome: '#1e1f22', bg: '#313338', surface: '#2b2d31', surfaceSoft: '#2e3035', surfaceMuted: '#383a40',
      line: '#3b3d44', lineStrong: '#4e5058', text: '#f2f3f5', textSoft: '#dbdee1', muted: '#949ba4', muted2: '#6d6f78',
      accent: '#5865f2', danger: '#f23f43', success: '#23a55a',
    },
  },
  {
    id: 'darcula',
    label: 'Darcula',
    dark: true,
    colors: {
      chrome: '#3c3f41', bg: '#2b2b2b', surface: '#313335', surfaceSoft: '#2f3133', surfaceMuted: '#393b3d',
      line: '#393b3d', lineStrong: '#515658', text: '#d0d0d0', textSoft: '#a9b7c6', muted: '#8c8c8c', muted2: '#5e6060',
      accent: '#cc7832', danger: '#ff6b68', success: '#7fa06b',
    },
  },
  {
    id: 'dracula',
    label: 'Dracula',
    dark: true,
    colors: {
      chrome: '#21222c', bg: '#282a36', surface: '#2d2f3d', surfaceSoft: '#2b2d3a', surfaceMuted: '#363849',
      line: '#363849', lineStrong: '#44475a', text: '#f8f8f2', textSoft: '#e2e2dc', muted: '#8f98c4', muted2: '#6272a4',
      accent: '#bd93f9', danger: '#ff5555', success: '#50fa7b',
    },
  },
  {
    id: 'gruvbox',
    label: 'Gruvbox',
    dark: true,
    colors: {
      chrome: '#1d2021', bg: '#282828', surface: '#32302f', surfaceSoft: '#2e2c2b', surfaceMuted: '#3c3836',
      line: '#3c3836', lineStrong: '#504945', text: '#ebdbb2', textSoft: '#d5c4a1', muted: '#a89984', muted2: '#7c6f64',
      accent: '#fe8019', danger: '#fb4934', success: '#b8bb26',
    },
  },
  {
    id: 'mocha',
    label: 'Catppuccin Mocha',
    dark: true,
    colors: {
      chrome: '#181825', bg: '#1e1e2e', surface: '#252537', surfaceSoft: '#232334', surfaceMuted: '#313244',
      line: '#2e2e42', lineStrong: '#45475a', text: '#cdd6f4', textSoft: '#bac2de', muted: '#9399b2', muted2: '#6c7086',
      accent: '#cba6f7', danger: '#f38ba8', success: '#a6e3a1',
    },
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    dark: true,
    colors: {
      chrome: '#16161e', bg: '#1a1b26', surface: '#1f2335', surfaceSoft: '#1d2030', surfaceMuted: '#292e42',
      line: '#292e42', lineStrong: '#3b4261', text: '#c0caf5', textSoft: '#a9b1d6', muted: '#828bb8', muted2: '#565f89',
      accent: '#7aa2f7', danger: '#f7768e', success: '#9ece6a',
    },
  },
  {
    id: 'github-dark',
    label: 'GitHub sombre',
    dark: true,
    colors: {
      chrome: '#010409', bg: '#0d1117', surface: '#161b22', surfaceSoft: '#131820', surfaceMuted: '#1c2229',
      line: '#21262d', lineStrong: '#30363d', text: '#e6edf3', textSoft: '#c9d1d9', muted: '#8d96a0', muted2: '#6e7681',
      accent: '#2f81f7', danger: '#f85149', success: '#3fb950',
    },
  },
  {
    id: 'solarized-dark',
    label: 'Solarized sombre',
    dark: true,
    colors: {
      chrome: '#00212b', bg: '#002b36', surface: '#073642', surfaceSoft: '#06313c', surfaceMuted: '#0a3f4c',
      line: '#0b3a45', lineStrong: '#1b4c58', text: '#e3dfd0', textSoft: '#93a1a1', muted: '#7f9295', muted2: '#586e75',
      accent: '#268bd2', danger: '#dc322f', success: '#859900',
    },
  },
];

export const THEMES_BY_ID = new Map(THEME_LIST.map((theme) => [theme.id, theme]));

export function themeOrDefault(id: string | undefined, dark: boolean): Theme {
  const theme = id ? THEMES_BY_ID.get(id) : undefined;
  if (theme && theme.dark === dark) {
    return theme;
  }
  return THEMES_BY_ID.get(dark ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME)!;
}

const mix = (color: string, amount: number, base: string) => `color-mix(in srgb, ${color} ${amount}%, ${base})`;

/** Every CSS variable a non-Verk theme sets on <html>. */
export function themeVariables(theme: Theme): Record<string, string> {
  const c = theme.colors;
  const warm = '#f0a14a';
  return {
    '--chrome': c.chrome,
    '--chrome-hover': mix(c.text, 7, c.chrome),
    '--chrome-active': mix(c.text, 11, c.chrome),
    '--bg': c.bg,
    '--sidebar': c.chrome,
    '--surface': c.surface,
    '--surface-soft': c.surfaceSoft,
    '--surface-muted': c.surfaceMuted,
    '--line': c.line,
    '--line-strong': c.lineStrong,
    '--text': c.text,
    '--text-soft': c.textSoft,
    '--muted': c.muted,
    '--muted-2': c.muted2,
    '--now': c.danger,
    '--danger': c.danger,
    '--danger-soft': mix(c.danger, 14, c.surface),
    '--danger-line': mix(c.danger, 30, c.surface),
    '--danger-hover': mix(c.danger, 20, c.surface),
    '--success': c.success,
    '--success-soft': mix(c.success, 14, c.surface),
    '--control-border': mix(c.text, 24, c.bg),
    '--strike': mix(c.text, 30, c.bg),
    '--hover-glass': theme.dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.66)',
    '--surface-glass': mix(c.surface, 88, 'transparent'),
    '--skeleton': c.surfaceMuted,
    '--skeleton-hi': c.surfaceSoft,
    '--backdrop': theme.dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(30, 30, 40, 0.22)',
    '--warm': mix(warm, theme.dark ? 18 : 14, c.surface),
    '--warn-soft': mix(warm, 6, c.surface),
    '--warn-line': mix(warm, 26, c.surface),
    '--ghost-hover-border': mix(c.text, 18, c.lineStrong),
    '--scroll-thumb': c.lineStrong,
    '--scroll-thumb-hover': mix(c.text, 20, c.lineStrong),
    '--panel-shadow': theme.dark
      ? '0 0 0 1px rgba(255, 255, 255, 0.05), 0 1px 3px rgba(0, 0, 0, 0.4)'
      : '0 0 0 1px rgba(20, 18, 24, 0.05), 0 1px 3px rgba(20, 18, 24, 0.05)',
  };
}

/** Accent tokens taken from the theme (accent setting « Celui du thème »). */
export function themeAccentVariables(theme: Theme): Record<string, string> {
  const { accent, surface } = theme.colors;
  if (theme.dark) {
    return {
      '--accent': accent,
      '--accent-strong': mix(accent, 72, '#ffffff'),
      '--accent-soft': mix(accent, 24, surface),
      '--accent-tint': mix(accent, 10, surface),
      '--accent-ring': mix(accent, 40, 'transparent'),
      '--accent-fill': accent,
      '--accent-fill-hover': mix(accent, 86, '#ffffff'),
      '--on-accent': '#121216',
    };
  }
  return {
    '--accent': accent,
    '--accent-strong': mix(accent, 78, '#000000'),
    '--accent-soft': mix(accent, 15, surface),
    '--accent-tint': mix(accent, 6, surface),
    '--accent-ring': mix(accent, 24, 'transparent'),
    '--accent-fill': mix(accent, 90, '#000000'),
    '--accent-fill-hover': mix(accent, 78, '#000000'),
    '--on-accent': '#ffffff',
  };
}
