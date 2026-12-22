import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH_TARGET, uiType } from '@/theme/tokens';

interface ToggleRowProps {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}

/** A setting that is on or off, said in words rather than with a switch. */
export function ToggleRow({ label, on, onChange }: ToggleRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!on)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      style={styles.row}
    >
      <Text style={[uiType.body, styles.label, { color: colors.ink }]}>{label}</Text>
      <Text style={on ? [uiType.strong, { color: colors.moss }] : [uiType.body, { color: colors.stone }]}>{on ? 'on' : 'off'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: TOUCH_TARGET, flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1 },
});
