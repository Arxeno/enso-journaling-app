import { createContext, useContext } from 'react';

import type { EnsoDb } from './types';

/** The open, migrated journal database. Provided once in the root layout. */
export const DatabaseContext = createContext<EnsoDb | null>(null);

export function useDb(): EnsoDb {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('useDb must be used inside DatabaseContext');
  return db;
}
