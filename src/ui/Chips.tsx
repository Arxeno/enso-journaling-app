import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';

interface ChipsProps<T extends string> {
  /** What is being chosen, for screen readers. */
  label: string;
  choices: readonly { value: T; label: string }[];
  chosen: T;
  onChoose: (value: T) => void;
}

/** One choice out of a few. The chosen one is heavier and outlined, not just coloured. */
export function Chips<T extends string>({ label, choices, chosen, onChoose }: ChipsProps<T>) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {choices.map((choice) => {
        const selected = choice.value === chosen;
        return (
          <Pressable
            key={choice.value}
            onPress={() => onChoose(choice.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            style={[styles.chip, { borderColor: selected ? colors.moss : colors.hairline }]}
          >
            <Text style={selected ? [uiType.strong, { color: colors.moss }] : [uiType.body, { color: colors.ink }]}>{choice.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: { minHeight: TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: space.m, borderWidth: 1.25, borderRadius: TOUCH_TARGET / 2 },
});
