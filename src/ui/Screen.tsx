import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';

import { GlyphButton } from './GlyphButton';

/** A screen away from the page: a way back, a title, and one thing below. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.fill, { backgroundColor: colors.paper, paddingTop: insets.top + space.s }]}>
      <View style={styles.header}>
        <GlyphButton name="back" label="back" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={[uiType.label, styles.title, { color: colors.stone }]}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The glyph's own padding brings its stroke close to the page margin.
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.m, paddingRight: space.page },
  title: { flex: 1 },
});
