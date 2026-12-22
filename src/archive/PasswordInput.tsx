import { StyleSheet, TextInput } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';

interface PasswordInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  shown: boolean;
  editable?: boolean;
}

export function PasswordInput({ label, value, onChange, shown, editable = true }: PasswordInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      editable={editable}
      secureTextEntry={!shown}
      placeholder={label}
      placeholderTextColor={colors.stone}
      cursorColor={colors.moss}
      selectionColor={`${colors.moss}40`}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      importantForAutofill="no"
      accessibilityLabel={label}
      style={[uiType.body, styles.input, { color: colors.ink, borderColor: colors.hairline }]}
    />
  );
}

const styles = StyleSheet.create({
  input: { minHeight: TOUCH_TARGET, borderWidth: 1.25, borderRadius: space.m, paddingHorizontal: space.m },
});
