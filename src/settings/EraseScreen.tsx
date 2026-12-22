import { sql } from 'drizzle-orm';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DatabaseContext';
import { entries, entryTags, settings as settingsTable, tags } from '@/db/schema';
import type { EnsoDb } from '@/db/types';
import { clearExports } from '@/export/deliver';
import { pinVault } from '@/lock/phone';
import { Unlock } from '@/lock/Unlock';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { ConfirmAction } from '@/ui/ConfirmAction';
import { Screen } from '@/ui/Screen';

import { useSettings } from './SettingsProvider';

/** Every entry, leaf and setting, all at once. Archives and exports elsewhere are not touched. */
export function eraseEverything(db: EnsoDb): void {
  db.transaction((tx) => {
    tx.delete(entryTags).run();
    tx.delete(entries).run();
    tx.delete(tags).run();
    tx.delete(settingsTable).run();
    // The search index keeps words of its own until it is rebuilt.
    tx.run(sql`INSERT INTO entries_fts(entries_fts) VALUES ('rebuild')`);
  });
  try {
    // Deleted rows linger in the file until it is rewritten. Only safe while there are
    // no entries: it may renumber them, and the search index goes by those numbers.
    db.run(sql`VACUUM`);
    db.run(sql`PRAGMA wal_checkpoint(TRUNCATE)`);
  } catch {
    // The rows are gone from the journal either way.
  }
}

/** Behind the lock if there is one: an open journal must not be erased by whoever holds the phone. */
export function EraseScreen() {
  const { colors } = useTheme();
  const db = useDb();
  const router = useRouter();
  const { settings, reload } = useSettings();
  const [known, setKnown] = useState(!settings.lockEnabled);
  const [failed, setFailed] = useState(false);

  const erase = () => {
    try {
      eraseEverything(db);
    } catch {
      setFailed(true);
      return;
    }
    void pinVault.removePin().catch(() => {});
    clearExports();
    // Back to the first launch, with today's page after it.
    router.dismissTo('/');
    reload();
  };

  return (
    <Screen title="erase everything">
      {known ? (
        <View style={styles.content}>
          <Text style={[uiType.body, { color: colors.ink }]}>
            every entry, fallen leaf and setting on this phone. only an archive you keep somewhere else can bring them back.
          </Text>
          <ConfirmAction
            label="erase everything"
            question="this can’t be undone. erase it all?"
            cancel="keep my journal"
            confirm="erase it all"
            onConfirm={erase}
          />
          {failed && <Text style={[uiType.label, { color: colors.ink }]}>that didn’t work, and nothing was erased. try again.</Text>}
        </View>
      ) : (
        <Unlock title="first, is it you?" onLetIn={() => setKnown(true)} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.l },
});
