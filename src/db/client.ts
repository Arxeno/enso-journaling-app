/**
 * The one database connection the app uses. Lives in the app's private storage
 * (files/SQLite/enso.db), which Android encrypts at rest and which is excluded
 * from every kind of backup (plugins/withEnsoAndroid.js).
 */
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import { configureConnection, DATABASE_NAME } from './connection';
import * as schema from './schema';
import type { EnsoDb } from './types';

const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });
configureConnection((sql) => sqlite.execSync(sql));

export const db: EnsoDb = drizzle(sqlite, { schema });
export { sqlite };
