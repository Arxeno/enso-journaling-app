/**
 * Ensō design tokens, from the PRD's "zen visual language" table.
 * Plain data only, so it can be unit-tested and used outside React.
 */

export type ThemeName = 'washi' | 'sumi';
export type ThemePreference = ThemeName | 'system';

export interface Colors {
  /** Page background. */
  paper: string;
  /** Body text and the writing itself. */
  ink: string;
  /** "Ink that dries": freshly typed words, a shade stronger than ink. */
  inkFresh: string;
  /** Secondary text, labels, glyphs. */
  stone: string;
  /** The one accent: selected states, the closing circle. */
  moss: string;
  /** Decorative only (faint rules, empty pebbles). Never the sole cue for anything. */
  hairline: string;
  /** Vermilion hanko. Used in one place only: the stamp when an export is made. */
  seal: string;
}

export interface Theme {
  name: ThemeName;
  colors: Colors;
  /** Status bar icon style that reads on this paper. */
  statusBar: 'dark' | 'light';
}

const SEAL = '#B5432F';

export const themes: Record<ThemeName, Theme> = {
  washi: {
    name: 'washi',
    statusBar: 'dark',
    colors: {
      paper: '#F4F1EA',
      ink: '#2B2A27',
      inkFresh: '#12110F',
      stone: '#6F6A61',
      moss: '#5E6B4E',
      hairline: '#DDD7CB',
      seal: SEAL,
    },
  },
  sumi: {
    name: 'sumi',
    statusBar: 'light',
    colors: {
      paper: '#1A1917',
      ink: '#E6E1D6',
      inkFresh: '#FBF8F1',
      stone: '#9C968B',
      moss: '#9DAE88',
      hairline: '#34322E',
      seal: SEAL,
    },
  },
};

export function resolveTheme(preference: ThemePreference, system: 'light' | 'dark' | null | undefined): Theme {
  if (preference === 'system') {
    return system === 'dark' ? themes.sumi : themes.washi;
  }
  return themes[preference];
}

// ---------------------------------------------------------------------------
// Type

export const fontFamily = {
  /** Newsreader, bundled (assets/fonts). Weights 400 and 600, each with italic. */
  serif: 'Newsreader',
  /** Inter, bundled. Weights 400 and 500. */
  sans: 'Inter',
} as const;

export type TextSize = 'small' | 'medium' | 'large';

/** Writing size in dp. The PRD's 19 pt is "medium". */
export const writingSizes: Record<TextSize, number> = {
  small: 17,
  medium: 19,
  large: 22,
};

export const WRITING_LINE_HEIGHT = 1.65;

export interface TextStyleToken {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight?: '400' | '500' | '600';
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: number;
}

export function writingStyle(size: TextSize): TextStyleToken {
  const fontSize = writingSizes[size];
  return {
    fontFamily: fontFamily.serif,
    fontSize,
    lineHeight: Math.round(fontSize * WRITING_LINE_HEIGHT),
    fontWeight: '400',
  };
}

/** Interface type: Inter 13–15, letter-spaced lowercase labels. */
export const uiType = {
  /** Small letter-spaced lowercase label: "begin when ready." */
  label: { fontFamily: fontFamily.sans, fontSize: 13, lineHeight: 18, letterSpacing: 0.6, fontWeight: '400' },
  /** Regular interface text: settings rows, preview counts. */
  body: { fontFamily: fontFamily.sans, fontSize: 15, lineHeight: 22, letterSpacing: 0.2, fontWeight: '400' },
  /** Emphasis inside the interface (selected chip, button). */
  strong: { fontFamily: fontFamily.sans, fontSize: 15, lineHeight: 22, letterSpacing: 0.4, fontWeight: '500' },
  /** Serif headings in reading views, e.g. a day's date. */
  heading: { fontFamily: fontFamily.serif, fontSize: 24, lineHeight: 32, fontWeight: '400' },
} as const satisfies Record<string, TextStyleToken>;

// ---------------------------------------------------------------------------
// Space

export const space = {
  xs: 4,
  s: 8,
  m: 16,
  l: 24,
  xl: 40,
  /** Horizontal page margin. Generous on purpose (ma, space). */
  page: 28,
} as const;

/** Glyph stroke width: thin, never filled. */
export const GLYPH_STROKE = 1.25;
/** Minimum touch target for glyphs, even when the drawing is small. */
export const TOUCH_TARGET = 48;

// ---------------------------------------------------------------------------
// Motion

export const motion = {
  /** Quick fade: chrome returning, chips. */
  fade: 300,
  /** Ink-settle transitions between screens. */
  settle: 450,
  /** Slowest ordinary transition the PRD allows. */
  slow: 600,
  /** The closing circle stroke. */
  closingCircle: 800,
  /** First-launch ensō drawing itself. */
  ensoIntro: 1200,
  /** Fresh words settle to normal ink over this long. */
  inkDry: 3000,
  /** Controls fade away after this long of typing. */
  chromeIdle: 3000,
  /** Ease-out cubic-bezier control points. Nothing bounces. */
  easeOut: [0.22, 1, 0.36, 1] as const,
} as const;

/**
 * Duration to use for an animation when the OS asks for reduced motion.
 * Movement is dropped; only a short cross-fade is kept so state changes are still visible.
 */
export function motionDuration(ms: number, reduceMotion: boolean): number {
  return reduceMotion ? Math.min(ms, 150) : ms;
}
