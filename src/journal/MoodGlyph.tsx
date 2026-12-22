import Svg, { Circle, Path } from 'react-native-svg';

import { GLYPH_STROKE } from '@/theme/tokens';

import type { Mood } from './mood';

/** A cloud whose base sits at y=18, or higher when something falls from it. */
const CLOUD = 'M7.5 18h9.2a3.8 3.8 0 0 0 .5-7.57 5.4 5.4 0 0 0-10.4-1.1A4.35 4.35 0 0 0 7.5 18Z';
const CLOUD_HIGH = 'M7.5 15h9.2a3.8 3.8 0 0 0 .5-7.57 5.4 5.4 0 0 0-10.4-1.1A4.35 4.35 0 0 0 7.5 15Z';

const PATHS: Record<Mood, string[]> = {
  5: ['M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.64 5.64l1.27 1.27M17.09 17.09l1.27 1.27M5.64 18.36l1.27-1.27M17.09 6.91l1.27-1.27'],
  4: [
    'M7 19.5h7.4a3.1 3.1 0 0 0 .4-6.17 4.4 4.4 0 0 0-8.45-.9A3.55 3.55 0 0 0 7 19.5Z',
    'M12.4 7.3a3.6 3.6 0 1 1 5.3 4.55M15.6 2.6v1.3M21.6 8.6h-1.3M19.85 4.35l-.92.92M11.35 4.35l.92.92',
  ],
  3: [CLOUD],
  2: [CLOUD_HIGH, 'M8.6 18l-.9 2.6M12.4 18l-.9 2.6M16.2 18l-.9 2.6'],
  1: [CLOUD_HIGH, 'M12.9 15.9l-2.2 3h2.8l-2 2.9'],
};

/** The small circle on the page: empty until a weather is chosen. */
export function MoodGlyph({ mood, color, size = 24 }: { mood: Mood | null; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={GLYPH_STROKE} strokeLinecap="round" strokeLinejoin="round">
      {mood === null && <Circle cx={12} cy={12} r={7} />}
      {mood === 5 && <Circle cx={12} cy={12} r={4.2} />}
      {mood !== null && PATHS[mood].map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}
