import { useRouter } from 'expo-router';
import { memo, useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DatabaseContext';
import { loadTimeline, type TimelineDay } from '@/journal/browseRepo';
import { hasFallenLeaves } from '@/journal/entriesRepo';
import { dayLabel, journalDay, systemClock } from '@/journal/time';
import { plainText } from '@/markdown/parse';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';

import { EntryStamp } from './EntryStamp';
import { useLoaded } from './useLoaded';

const DAYS_AT_A_TIME = 40;

/** B1: every day that has writing, newest first. */
export function JournalScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useDb();
  const { dayStartHour } = useSettings().settings;
  const [limit, setLimit] = useState(DAYS_AT_A_TIME);

  const load = useCallback(
    () => ({
      today: journalDay(systemClock(), dayStartHour),
      days: loadTimeline(db, limit),
      leaves: hasFallenLeaves(db),
    }),
    [db, dayStartHour, limit],
  );
  const [{ today, days, leaves }] = useLoaded(load);
  const openDay = useCallback((day: string) => router.push({ pathname: '/day/[day]', params: { day } }), [router]);

  return (
    <Screen title="journal">
      <FlatList
        data={days}
        keyExtractor={(item) => item.day}
        renderItem={({ item }) => <Day item={item} today={today} onOpen={openDay} />}
        onEndReached={() => {
          if (days.length >= limit) setLimit(limit + DAYS_AT_A_TIME);
        }}
        contentContainerStyle={styles.days}
        ListEmptyComponent={<Text style={[uiType.body, { color: colors.stone }]}>nothing here yet. that’s fine.</Text>}
      />
      {(days.length > 0 || leaves) && (
        <View style={[styles.foot, { paddingBottom: insets.bottom }]}>
          {days.length > 0 && (
            <>
              <TextButton label="search" onPress={() => router.push('/search')} />
              <TextButton label="stones" hint="the whole year, a stone for each day you wrote." onPress={() => router.push('/stones')} />
            </>
          )}
          {leaves && <TextButton label="fallen leaves" onPress={() => router.push('/leaves')} />}
        </View>
      )}
    </Screen>
  );
}

const Day = memo(function Day({ item, today, onOpen }: { item: TimelineDay; today: string; onOpen: (day: string) => void }) {
  const { colors, writing } = useTheme();
  return (
    <Pressable onPress={() => onOpen(item.day)} accessibilityRole="button" style={styles.day}>
      <Text style={[uiType.strong, { color: colors.ink }]}>{dayLabel(item.day, today)}</Text>
      {item.entries.map((entry) => {
        const opening = plainText(entry.opening);
        return (
          <View key={entry.id} style={styles.entry}>
            <EntryStamp createdAt={entry.createdAt} mood={entry.mood} />
            {opening !== '' && (
              <Text numberOfLines={3} style={[writing, { color: colors.ink }]}>
                {opening}
              </Text>
            )}
          </View>
        );
      })}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  days: { paddingHorizontal: space.page, paddingTop: space.m, paddingBottom: space.l },
  day: { paddingBottom: space.xl },
  entry: { paddingTop: space.m, gap: space.xs },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.l, paddingHorizontal: space.m },
});
