import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, StyleSheet, Text } from 'react-native';

import { useDb } from '@/db/DatabaseContext';
import type { EntryRow } from '@/db/schema';
import { loadEntry } from '@/journal/entriesRepo';
import { EntrySession } from '@/journal/EntrySession';
import { dayLabel, journalDay, systemClock } from '@/journal/time';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';

import { newEntryId, useSessionLifecycle } from './useSessionLifecycle';
import { WritingPage } from './WritingPage';

/** An earlier entry, opened from the day view to be edited. */
export function EntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const { colors } = useTheme();
  const [row] = useState(() => loadEntry(db, id));
  if (row) return <EntryPage row={row} />;
  return (
    <Screen title="">
      <Text style={[uiType.body, styles.gone, { color: colors.stone }]}>this entry isn’t here any more.</Text>
    </Screen>
  );
}

function EntryPage({ row }: { row: EntryRow }) {
  const db = useDb();
  const router = useRouter();
  const { dayStartHour } = useSettings().settings;
  const [today] = useState(() => journalDay(systemClock(), dayStartHour));
  const [session] = useState(() => new EntrySession({ db, clock: systemClock, newId: newEntryId, dayStartHour, editing: row }));
  const entry = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useSessionLifecycle(session);

  useEffect(() => {
    // Leaving would lose words that couldn't be saved, so stay until they are.
    const back = BackHandler.addEventListener('hardwareBackPress', () => !session.flush());
    return () => back.remove();
  }, [session]);

  const leave = () => {
    Keyboard.dismiss();
    router.back();
  };

  return (
    <WritingPage
      session={session}
      entry={entry}
      label="this entry"
      day={dayLabel(entry.day, today)}
      placeholder="an empty page. leaving it lets the entry fall."
      autoFocus
      canFinish
      doneHint="keeps your changes and goes back."
      onDone={() => {
        if (session.flush()) leave();
      }}
      foot={
        <TextButton
          label="move to fallen leaves"
          hint="it can be brought back for 30 days."
          onPress={() => {
            if (!session.letFall()) return;
            AccessibilityInfo.announceForAccessibility('moved to fallen leaves');
            leave();
          }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  gone: { paddingHorizontal: space.page, paddingTop: space.l },
});
