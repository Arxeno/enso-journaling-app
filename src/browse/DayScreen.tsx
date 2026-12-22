import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DatabaseContext';
import { loadDay } from '@/journal/browseRepo';
import { dayLabel, journalDay, systemClock } from '@/journal/time';
import { Markdown } from '@/markdown/Markdown';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';

import { EntryStamp } from './EntryStamp';
import { useLoaded } from './useLoaded';

/** One day, read as it was written. Tapping an entry edits it. */
export function DayScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useDb();
  const { dayStartHour } = useSettings().settings;

  const load = useCallback(
    () => ({ today: journalDay(systemClock(), dayStartHour), entries: loadDay(db, day) }),
    [db, day, dayStartHour],
  );
  const [{ today, entries }] = useLoaded(load);

  return (
    <Screen title={dayLabel(day, today)}>
      <ScrollView contentContainerStyle={[styles.entries, { paddingBottom: insets.bottom + space.xl }]}>
        {entries.length === 0 && <Text style={[uiType.body, { color: colors.stone }]}>nothing left on this day.</Text>}
        {entries.map((entry) => (
          <Pressable
            key={entry.id}
            onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
            accessibilityRole="button"
            accessibilityHint="edits this entry"
            style={styles.entry}
          >
            <EntryStamp createdAt={entry.createdAt} mood={entry.mood} />
            <Markdown text={entry.body} />
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  entries: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.xl },
  entry: { gap: space.s },
});
