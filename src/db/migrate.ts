import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import bundle from '../../drizzle/migrations';
import type { EnsoDb } from './types';

/**
 * Applies any pending migrations inside one transaction. Drizzle records each
 * applied migration in __drizzle_migrations, so this is safe to run on every launch.
 */
export function runMigrations(db: EnsoDb): Promise<void> {
  return migrate(db, bundle);
}
