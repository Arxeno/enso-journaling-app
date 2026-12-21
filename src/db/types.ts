import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';

import type * as schema from './schema';

/** The app's Drizzle database. Tests build the same type over node:sqlite. */
export type EnsoDb = ExpoSQLiteDatabase<typeof schema>;
