/**
 * Connection settings applied every time the database opens.
 *
 * - WAL: readers never block the writer, and a crash mid-write cannot corrupt the file.
 * - synchronous=FULL: a committed transaction is on disk even after a power cut,
 *   not just after the app is killed ("never lose text").
 * - foreign_keys: entry_tags may only point at real entries and tags.
 * - busy_timeout: wait briefly instead of failing if another connection holds a lock.
 */
export const CONNECTION_PRAGMAS = [
  'PRAGMA journal_mode = WAL',
  'PRAGMA synchronous = FULL',
  'PRAGMA foreign_keys = ON',
  'PRAGMA busy_timeout = 3000',
] as const;

export const DATABASE_NAME = 'enso.db';

export function configureConnection(exec: (sql: string) => void): void {
  for (const pragma of CONNECTION_PRAGMAS) {
    exec(pragma);
  }
}
