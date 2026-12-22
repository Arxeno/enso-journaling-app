/** B3: full-text search, on the phone, over entries_fts. */
import { sql } from 'drizzle-orm';

import type { EnsoDb } from '@/db/types';
import { plainText } from '@/markdown/parse';

export interface SearchHit {
  id: string;
  day: string;
  createdAt: string;
  mood: number | null;
  /** Some of the text around the words, those marked. */
  excerpt: { text: string; found: boolean }[];
}

export const MOST_HITS = 100;

// Characters nobody types, around each word found.
const OPEN = '\u0002';
const CLOSE = '\u0003';

/**
 * Every word must be there, in any order; each may be only the beginning ("walk" finds
 * "walking"). Case, accents and signs such as # don't matter, and nothing typed is
 * taken as a search command. Null if there is no word in it.
 */
export function toQuery(typed: string): string | null {
  const words = typed.match(/[\p{L}\p{N}\p{M}]+/gu);
  return words ? words.map((word) => `"${word}"*`).join(' ') : null;
}

/** Newest first, like the journal. Fallen leaves are left out. */
export function searchEntries(db: EnsoDb, typed: string): SearchHit[] {
  const query = toQuery(typed);
  if (query === null) return [];
  // Making an excerpt is the slow part, so first choose the entries that will be shown.
  const rows = db.all<{ id: string; day: string; createdAt: string; mood: number | null; excerpt: string }>(sql`
    WITH hits AS MATERIALIZED (
      SELECT e.rowid AS hit FROM entries_fts JOIN entries e ON e.rowid = entries_fts.rowid
      WHERE entries_fts MATCH ${query} AND e.deleted_at IS NULL
      ORDER BY e.day DESC, e.id DESC
      LIMIT ${MOST_HITS}
    )
    SELECT e.id AS id, e.day AS day, e.created_at AS createdAt, e.mood AS mood,
           snippet(entries_fts, 0, ${OPEN}, ${CLOSE}, '…', 24) AS excerpt
    FROM entries_fts JOIN entries e ON e.rowid = entries_fts.rowid
    WHERE entries_fts MATCH ${query} AND entries_fts.rowid IN (SELECT hit FROM hits)
    ORDER BY e.day DESC, e.id DESC`);
  return rows.map((row) => ({ ...row, excerpt: splitExcerpt(row.excerpt) }));
}

function splitExcerpt(marked: string): SearchHit['excerpt'] {
  return plainText(marked)
    .replace(/\s+/g, ' ')
    .split(new RegExp(`(${OPEN}[^${CLOSE}]*${CLOSE}?)`))
    .map((part) => ({ text: part.replaceAll(OPEN, '').replaceAll(CLOSE, ''), found: part.startsWith(OPEN) }))
    .filter((part) => part.text !== '');
}
