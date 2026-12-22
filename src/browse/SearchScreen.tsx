import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DatabaseContext';
import { dayLabel, journalDay, systemClock } from '@/journal/time';
import { useLockStatus } from '@/lock/LockProvider';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, TOUCH_TARGET, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';

import { EntryStamp } from './EntryStamp';
import { MOST_HITS, searchEntries, toQuery } from './searchRepo';
import { useLoaded } from './useLoaded';

/** Waits for a pause in typing, so a long journal isn't searched for every letter. */
const PAUSE_MS = 150;

export function SearchScreen() {
  const { colors, writing } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useDb();
  const { dayStartHour } = useSettings().settings;
  const locked = useLockStatus() === 'locked';
  const [typed, setTyped] = useState('');
  const [wanted, setWanted] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setWanted(typed), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const load = useCallback(
    () => ({ today: journalDay(systemClock(), dayStartHour), hits: searchEntries(db, wanted) }),
    [db, dayStartHour, wanted],
  );
  const [{ today, hits }] = useLoaded(load);

  return (
    <Screen title="search">
      <TextInput
        autoFocus={!locked}
        defaultValue=""
        onChangeText={setTyped}
        placeholder="a word, or the start of one"
        placeholderTextColor={colors.stone}
        cursorColor={colors.moss}
        selectionColor={`${colors.moss}40`}
        autoCapitalize="none"
        autoComplete="off"
        importantForAutofill="no"
        accessibilityLabel="search your journal"
        style={[uiType.body, styles.input, { color: colors.ink, borderColor: colors.hairline }]}
      />
      <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.count, { color: colors.stone }]}>
        {toQuery(wanted) === null ? '' : summary(hits.length)}
      </Text>
      <FlatList
        data={hits}
        keyExtractor={(hit) => hit.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.hits, { paddingBottom: insets.bottom + space.xl }]}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/day/[day]', params: { day: item.day } })}
            accessibilityRole="button"
            accessibilityHint="opens that day"
            style={styles.hit}
          >
            <Text style={[uiType.strong, { color: colors.ink }]}>{dayLabel(item.day, today)}</Text>
            <EntryStamp createdAt={item.createdAt} mood={item.mood} />
            <Text style={[writing, { color: colors.ink }]}>
              {item.excerpt.map(({ text, found }, i) => (
                <Text key={i} style={found && styles.found}>
                  {text}
                </Text>
              ))}
            </Text>
          </Pressable>
        )}
      />
    </Screen>
  );
}

function summary(hits: number): string {
  if (hits === 0) return 'nothing with that in it.';
  if (hits >= MOST_HITS) return `the latest ${MOST_HITS} entries. another word would narrow it down.`;
  return hits === 1 ? 'one entry' : `${hits} entries`;
}

const styles = StyleSheet.create({
  input: { minHeight: TOUCH_TARGET, borderWidth: 1.25, borderRadius: TOUCH_TARGET / 2, paddingHorizontal: space.m, marginHorizontal: space.page, marginTop: space.m },
  count: { minHeight: uiType.label.lineHeight, marginHorizontal: space.page, marginTop: space.s },
  hits: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.l },
  hit: { gap: space.xs },
  found: { fontWeight: '600' },
});
