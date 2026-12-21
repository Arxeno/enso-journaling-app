// Milestone 1 placeholder: shows the theme and bundled fonts are wired up.
// Milestone 2 replaces this with today's writing page.
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';

export default function Today() {
  const { colors, writing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingTop: insets.top + space.xl, backgroundColor: colors.paper }]}>
      <Text style={[uiType.label, { color: colors.stone }]}>begin when ready.</Text>
      <Text style={[writing, { color: colors.ink, marginTop: space.l }]}>
        Open, breathe, write, close. <Text style={{ fontStyle: 'italic' }}>Imperfect, unhurried,</Text>{' '}
        <Text style={{ fontWeight: '600' }}>complete.</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: space.page },
});
