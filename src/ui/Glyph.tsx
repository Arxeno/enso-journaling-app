import Svg, { Path } from 'react-native-svg';

import { GLYPH_STROKE } from '@/theme/tokens';

/** Thin strokes, never filled. */
const PATHS = {
  journal: 'M12 6.6C10.3 5.4 7.8 4.9 4.4 4.9v13c3.4 0 5.9.5 7.6 1.7 1.7-1.2 4.2-1.7 7.6-1.7v-13c-3.4 0-5.9.5-7.6 1.7ZM12 6.6v13',
  export: 'M12 15.2V4M7.9 7.9 12 3.9l4.1 4M5 13.4v5.7h14v-5.7',
  settings: 'M4 8h8.4M16.8 8H20M4 16h3.2M11.6 16H20M12.4 8a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0M7.2 16a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0',
  back: 'M14.6 5.4 8 12l6.6 6.6',
  next: 'M9.4 5.4 16 12l-6.6 6.6',
} as const;

export type GlyphName = keyof typeof PATHS;

export function Glyph({ name, color, size = 24 }: { name: GlyphName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={GLYPH_STROKE} strokeLinecap="round" strokeLinejoin="round">
      <Path d={PATHS[name]} />
    </Svg>
  );
}
