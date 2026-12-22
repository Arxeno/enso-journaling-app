import { useRouter } from 'expo-router';
import { memo, useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DatabaseContext';
import { monthWeeks, type Month } from '@/journal/calendar';
import { dayLabel, dayParts, journalDay, systemClock } from '@/journal/time';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';
import { GlyphButton } from '@/ui/GlyphButton';
import { Screen } from '@/ui/Screen';

import { loadStones, monthsWithStones, stoneFor, yearsBeside } from './stones';
import { useLoaded } from './useLoaded';

/** B2: a year at a glance, a pebble for each day that was written. Gaps are just sand. */
export function StonesScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useDb();
  const { dayStartHour } = useSettings().settings;
  const [year, setYear] = useState(() => {
    const now = Number(journalDay(systemClock(), dayStartHour).slice(0, 4));
    // In the first days of January, last year is still the one to look at.
    return loadStones(db, now).size > 0 ? now : (yearsBeside(db, now).before ?? now);
  });

  const load = useCallback(() => {
    const stones = loadStones(db, year);
    return { today: journalDay(systemClock(), dayStartHour), stones, months: monthsWithStones(stones), beside: yearsBeside(db, year) };
  }, [db, dayStartHour, year]);
  const [{ today, stones, months, beside }] = useLoaded(load);
  const open = useCallback((day: string) => router.push({ pathname: '/day/[day]', params: { day } }), [router]);
  const turn = (label: string, name: 'back' | 'next', to: number | null) =>
    to === null ? <View style={styles.noYear} /> : <GlyphButton name={name} label={label} onPress={() => setYear(to)} />;

  return (
    <Screen title="stones">
      <View style={styles.year}>
        {turn('year before', 'back', beside.before)}
        <Text accessibilityLiveRegion="polite" style={[uiType.heading, { color: colors.ink }]}>
          {year}
        </Text>
        {turn('year after', 'next', beside.after)}
      </View>
      <FlatList
        data={months}
        extraData={stones}
        keyExtractor={(month) => month}
        renderItem={({ item }) => <Sand month={item} stones={stones} today={today} onOpen={open} />}
        contentContainerStyle={[styles.months, { paddingBottom: insets.bottom + space.xl }]}
        ListEmptyComponent={<Text style={[uiType.body, { color: colors.stone }]}>only sand. that’s fine.</Text>}
      />
    </Screen>
  );
}

interface SandProps {
  month: Month;
  stones: ReadonlyMap<string, number>;
  today: string;
  onOpen: (day: string) => void;
}

/** One month, in weeks from Monday. */
const Sand = memo(function Sand({ month, stones, today, onOpen }: SandProps) {
  const { colors } = useTheme();
  return (
    <View>
      <Text accessibilityRole="header" style={[uiType.label, { color: colors.stone }]}>
        {dayParts(`${month}-01`).month.toLowerCase()}
      </Text>
      {monthWeeks(month).map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((day, j) => {
            const words = day === null ? undefined : stones.get(day);
            if (day === null || words === undefined) return <View key={j} style={styles.cell} />;
            const { width, height, turn } = stoneFor(day, words);
            return (
              <Pressable
                key={j}
                onPress={() => onOpen(day)}
                accessibilityRole="button"
                accessibilityLabel={`${dayLabel(day, today)}, ${words} ${words === 1 ? 'word' : 'words'}`}
                style={styles.cell}
              >
                <View style={{ width, height, borderRadius: height / 2, backgroundColor: colors.stone, transform: [{ rotate: `${turn}deg` }] }} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  year: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.m },
  noYear: { width: TOUCH_TARGET },
  months: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.l },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
});
