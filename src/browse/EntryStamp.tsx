import { Text } from 'react-native';

import { moodLabel, toMood } from '@/journal/mood';
import { timeOfDay } from '@/journal/time';
import { useTheme } from '@/theme/ThemeProvider';
import { uiType } from '@/theme/tokens';

/** "07:12 · light cloud". Moods are words here: a column of icons would be noise. */
export function EntryStamp({ createdAt, mood }: { createdAt: string; mood: number | null }) {
  const { colors } = useTheme();
  const weather = toMood(mood);
  return (
    <Text style={[uiType.label, { color: colors.stone }]}>
      {timeOfDay(createdAt)}
      {weather !== null && ` · ${moodLabel(weather)}`}
    </Text>
  );
}
