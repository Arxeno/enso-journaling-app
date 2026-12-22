import { useCallback, useState } from 'react';
import { AccessibilityInfo, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDb } from '@/db/DatabaseContext';
import { daysLeft, emptyFallenLeaves, LEAF_DAYS, loadFallenLeaves, restoreEntry, type FallenLeaf } from '@/journal/entriesRepo';
import { dayLabel, journalDay, systemClock } from '@/journal/time';
import { plainText } from '@/markdown/parse';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { ConfirmAction } from '@/ui/ConfirmAction';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';

import { EntryStamp } from './EntryStamp';
import { useLoaded } from './useLoaded';

/** B5: deleted entries, kept for 30 days. */
export function LeavesScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { dayStartHour } = useSettings().settings;

  const load = useCallback(() => {
    const now = systemClock();
    return {
      now: now.ms,
      today: journalDay(now, dayStartHour),
      leaves: loadFallenLeaves(db).filter((leaf) => daysLeft(leaf, now.ms) > 0),
    };
  }, [db, dayStartHour]);
  const [{ now, today, leaves }, reload] = useLoaded(load);

  const bringBack = (leaf: FallenLeaf) => {
    restoreEntry(db, leaf.id);
    AccessibilityInfo.announceForAccessibility(`back on ${dayLabel(leaf.day, today)}`);
    reload();
  };

  return (
    <Screen title="fallen leaves">
      <FlatList
        data={leaves}
        keyExtractor={(leaf) => leaf.id}
        contentContainerStyle={[styles.leaves, { paddingBottom: insets.bottom + space.xl }]}
        ListHeaderComponent={
          <Text style={[uiType.body, { color: colors.stone }]}>
            {leaves.length === 0 ? 'nothing has fallen.' : `entries you let go rest here for ${LEAF_DAYS} days, then they are gone for good.`}
          </Text>
        }
        renderItem={({ item }) => <Leaf leaf={item} today={today} days={daysLeft(item, now)} onBringBack={bringBack} />}
        ListFooterComponent={
          leaves.length === 0 ? undefined : (
            <ConfirmAction
              label="empty fallen leaves"
              question={`${leaves.length === 1 ? 'this entry' : `these ${leaves.length} entries`} will be gone for good. it can’t be undone.`}
              cancel="keep them"
              confirm="let them go"
              onConfirm={() => {
                emptyFallenLeaves(db);
                reload();
              }}
            />
          )
        }
      />
    </Screen>
  );
}

interface LeafProps {
  leaf: FallenLeaf;
  today: string;
  days: number;
  onBringBack: (leaf: FallenLeaf) => void;
}

function Leaf({ leaf, today, days, onBringBack }: LeafProps) {
  const { colors, writing } = useTheme();
  const [whole, setWhole] = useState(false);
  const text = plainText(leaf.body);
  return (
    <View>
      <Pressable
        onPress={() => setWhole(!whole)}
        accessibilityRole="button"
        accessibilityHint={whole ? 'shows less' : 'shows all of it'}
        style={styles.leaf}
      >
        <Text style={[uiType.strong, { color: colors.ink }]}>{dayLabel(leaf.day, today)}</Text>
        <EntryStamp createdAt={leaf.createdAt} mood={leaf.mood} />
        {text !== '' && (
          <Text numberOfLines={whole ? undefined : 3} style={[writing, { color: colors.ink }]}>
            {text}
          </Text>
        )}
        <Text style={[uiType.label, { color: colors.stone }]}>{days === 1 ? 'one more day' : `${days} more days`}</Text>
      </Pressable>
      <TextButton label="bring back" strong onPress={() => onBringBack(leaf)} />
    </View>
  );
}

const styles = StyleSheet.create({
  leaves: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.l },
  leaf: { gap: space.xs },
});
