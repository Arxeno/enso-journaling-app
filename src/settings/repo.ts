import { settings as settingsTable } from '@/db/schema';
import type { EnsoDb } from '@/db/types';

import { parseSettings, serializeSetting, type SettingKey, type Settings } from './definitions';

export function loadSettings(db: EnsoDb): Settings {
  return parseSettings(db.select().from(settingsTable).all());
}

export function saveSetting<K extends SettingKey>(db: EnsoDb, key: K, value: Settings[K]): void {
  const text = serializeSetting(key, value);
  db.transaction((tx) => {
    tx.insert(settingsTable)
      .values({ key, value: text })
      .onConflictDoUpdate({ target: settingsTable.key, set: { value: text } })
      .run();
  });
}
