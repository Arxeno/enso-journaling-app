import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SessionSnapshot } from '@/journal/EntrySession';
import { moodLabel } from '@/journal/mood';
import { timeOfDay } from '@/journal/time';
import { Fade } from '@/motion/Fade';
import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';

interface PageHeaderProps {
  entry: SessionSnapshot;
  day: string;
  canFinish: boolean;
  doneHint: string;
  visible: boolean;
  onReveal: () => void;
  onMood: () => void;
  onDone: () => void;
}

/**
 * Everything on the page that isn't writing: the day, the weather and "done".
 * When it has faded, touching anywhere along the top edge brings it back, and that
 * first touch never presses a control that can't be seen.
 */
export function PageHeader({ entry, day, canFinish, doneHint, visible, onReveal, onMood, onDone }: PageHeaderProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ paddingTop: insets.top + space.s }}>
      <Fade visible={visible} style={styles.row}>
        <View style={styles.when}>
          <Text accessibilityRole="header" style={[uiType.label, { color: colors.stone }]}>
            {day}
          </Text>
          {entry.startedAt && <Text style={[uiType.label, { color: colors.stone }]}>{timeOfDay(entry.startedAt)}</Text>}
        </View>
        <Pressable
          onPress={onMood}
          accessibilityRole="button"
          accessibilityLabel={entry.mood === null ? 'set the weather' : `weather: ${moodLabel(entry.mood)}`}
          style={styles.control}
        >
          {/* In words, like everywhere else: with the three glyphs below, a fourth would be too many. */}
          <Text style={entry.mood === null ? [uiType.body, { color: colors.stone }] : [uiType.strong, { color: colors.moss }]}>
            {entry.mood === null ? 'weather' : moodLabel(entry.mood)}
          </Text>
        </Pressable>
        <Fade visible={canFinish}>
          <Pressable
            onPress={onDone}
            accessibilityRole="button"
            accessibilityHint={doneHint}
            style={styles.control}
          >
            <Text style={[uiType.strong, { color: colors.moss }]}>done</Text>
          </Pressable>
        </Fade>
      </Fade>
      {!visible && (
        <Pressable onPressIn={onReveal} accessibilityRole="button" accessibilityLabel="show controls" style={StyleSheet.absoluteFill} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.page, paddingRight: space.page - space.s },
  when: { flex: 1, minHeight: TOUCH_TARGET, justifyContent: 'center' },
  control: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
