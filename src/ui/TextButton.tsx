import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH_TARGET, uiType } from '@/theme/tokens';

interface TextButtonProps {
  label: string;
  onPress: () => void;
  /** The action the screen expects next, rather than a quiet alternative. */
  strong?: boolean;
  hint?: string;
}

export function TextButton({ label, onPress, strong = false, hint }: TextButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint={hint} style={styles.target}>
      <Text style={strong ? [uiType.strong, { color: colors.moss }] : [uiType.body, { color: colors.stone }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, justifyContent: 'center' },
});
