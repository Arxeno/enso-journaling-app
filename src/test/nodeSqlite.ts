/**
 * Test-only: a stand-in for expo-sqlite's synchronous API, backed by Node's
 * built-in node:sqlite. It implements just what Drizzle's expo-sqlite driver
 * calls, so tests run the real Drizzle driver, the real migrations and the real
 * pragmas against a real SQLite file — no mocks of our own queries.
 */
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import { configureConnection } from '@/db/connection';
import * as schema from '@/db/schema';
import type { EnsoDb } from '@/db/types';

type Params = SQLInputValue[];

function toParams(params: unknown): Params {
  if (params === undefined) return [];
  if (Array.isArray(params)) return params as Params;
  return [params as SQLInputValue];
}

function wrapStatement(stmt: StatementSync) {
  return {
    executeSync(params?: unknown) {
      const p = toParams(params);
      let ran: { changes: number | bigint; lastInsertRowid: number | bigint } | undefined;
      const run = () => (ran ??= stmt.run(...p));
      return {
        get changes() {
          return Number(run().changes);
        },
        get lastInsertRowId() {
          return Number(run().lastInsertRowid);
        },
        getAllSync: () => stmt.all(...p),
        getFirstSync: () => stmt.get(...p) ?? null,
      };
    },
    executeForRawResultSync(params?: unknown) {
      const p = toParams(params);
      return {
        getAllSync: () => {
          stmt.setReturnArrays(true);
          try {
            return stmt.all(...p);
          } finally {
            stmt.setReturnArrays(false);
          }
        },
      };
    },
    finalizeSync() {},
  };
}

export interface TestDatabase {
  db: EnsoDb;
  raw: DatabaseSync;
  path: string;
  /** Close the connection and delete the temporary files. */
  dispose(): void;
}

/** Opens a fresh database in a temp folder with the app's connection pragmas. */
export function openTestDatabase(): TestDatabase {
  const dir = mkdtempSync(join(tmpdir(), 'enso-test-'));
  const path = join(dir, 'enso.db');
  const raw = new DatabaseSync(path);
  configureConnection((sql) => raw.exec(sql));

  const client = {
    prepareSync: (sql: string) => wrapStatement(raw.prepare(sql)),
    execSync: (sql: string) => raw.exec(sql),
  };

  const db = drizzle(client as unknown as SQLiteDatabase, { schema });
  return {
    db,
    raw,
    path,
    dispose() {
      if (raw.isOpen) raw.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
