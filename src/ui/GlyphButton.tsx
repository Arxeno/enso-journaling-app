import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH_TARGET, uiType } from '@/theme/tokens';

import { Glyph, type GlyphName } from './Glyph';

interface GlyphButtonProps {
  name: GlyphName;
  label: string;
  onPress: () => void;
}

/** A glyph to tap. Holding it shows its name, so nothing has to be guessed. */
export function GlyphButton({ name, label, onPress }: GlyphButtonProps) {
  const { colors } = useTheme();
  const [named, setNamed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={() => setNamed(true)}
      onPressOut={() => setNamed(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.target}
    >
      <Glyph name={name} color={colors.stone} />
      {named && (
        <View style={styles.name}>
          <Text numberOfLines={1} style={[uiType.label, { color: colors.ink }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  // Above the glyph, clear of the finger, and wider than it if need be.
  name: { position: 'absolute', bottom: TOUCH_TARGET, width: TOUCH_TARGET * 3, alignItems: 'center' },
});
