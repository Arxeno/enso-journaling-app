import { useEffect } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { MOODS, type Mood } from '@/journal/mood';
import { Fade } from '@/motion/Fade';
import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';

interface MoodPickerProps {
  visible: boolean;
  mood: Mood | null;
  onPick: (mood: Mood | null) => void;
  onClose: () => void;
}

/** M1: the five weathers, in words, over the page. Touching anywhere else closes it. */
export function MoodPicker({ visible, mood, onPick, onClose }: MoodPickerProps) {
  const { colors } = useTheme();

  useEffect(() => {
    if (!visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [visible, onClose]);

  return (
    <Fade visible={visible} style={[StyleSheet.absoluteFill, { backgroundColor: colors.paper }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <ScrollView keyboardShouldPersistTaps="always" style={styles.list} contentContainerStyle={styles.rows}>
        <Text style={[uiType.label, styles.question, { color: colors.stone }]}>how is the weather inside?</Text>
        {MOODS.map(({ value, label }) => {
          const chosen = value === mood;
          return (
            <Pressable
              key={value}
              onPress={() => onPick(value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              style={styles.row}
            >
              <Text style={[chosen ? uiType.strong : uiType.body, { color: chosen ? colors.moss : colors.ink }]}>{label}</Text>
            </Pressable>
          );
        })}
        {mood !== null && (
          <Pressable onPress={() => onPick(null)} accessibilityRole="button" style={styles.row}>
            <Text style={[uiType.body, { color: colors.stone }]}>leave it unsaid</Text>
          </Pressable>
        )}
      </ScrollView>
    </Fade>
  );
}

const styles = StyleSheet.create({
  // Only as tall as its rows, so the space below still closes the picker.
  list: { flexGrow: 0 },
  rows: { alignItems: 'flex-end', paddingHorizontal: space.page, paddingBottom: space.l },
  question: { paddingVertical: space.m },
  row: { minHeight: TOUCH_TARGET, minWidth: TOUCH_TARGET * 3, justifyContent: 'center', alignItems: 'flex-end' },
});
