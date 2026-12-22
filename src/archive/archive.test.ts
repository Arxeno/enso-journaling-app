import { createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

import { runMigrations } from '@/db/migrate';
import { entries, entryTags, settings as settingsTable } from '@/db/schema';
import { dropEntry, loadFallenLeaves, purgeFallenLeaves, saveEntry } from '@/journal/entriesRepo';
import type { Mood } from '@/journal/mood';
import { loadSettings, saveSetting } from '@/settings/repo';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { loadForArchive, planRestore, restoreEntries, settingsToRestore } from './archiveRepo';
import { ArchiveError, seal, unseal } from './container';
import { ARCHIVED_SETTINGS, decodeContents, encodeContents, type ArchivedEntry } from './contents';

const PASSWORD = 'quiet river stone';
const random = (n: number) => new Uint8Array(randomBytes(n));
const bytes = (text: string) => new TextEncoder().encode(text);
const problemOf = (work: Promise<unknown>) =>
  work.then(
    () => 'none',
    (e) => (e instanceof ArchiveError ? e.problem : `not an ArchiveError: ${e}`),
  );

describe('the sealed file', () => {
  let file: Uint8Array;
  beforeAll(async () => {
    file = await seal(bytes('slow morning ☔'), PASSWORD, random);
  });
  const altered = (at: number, by = 1) => {
    const copy = file.slice();
    copy[at] = copy[at]! ^ by;
    return copy;
  };

  it('opens with its password', async () => {
    expect(new TextDecoder().decode(await unseal(file, PASSWORD))).toBe('slow morning ☔');
  });

  it('is standard scrypt and AES-256-GCM, as docs/enso-archive.md says', () => {
    const key = scryptSync(PASSWORD, file.slice(8, 24), 48, { N: 2 ** file[5]!, r: file[6]!, p: file[7]!, maxmem: 2 ** 26 });
    expect([...key.subarray(32)]).toEqual([...file.slice(36, 52)]);
    const aes = createDecipheriv('aes-256-gcm', key.subarray(0, 32), file.slice(24, 36));
    aes.setAAD(file.slice(0, 52));
    aes.setAuthTag(file.slice(-16));
    expect(Buffer.concat([aes.update(file.slice(52, -16)), aes.final()]).toString()).toBe('slow morning ☔');
  });

  it('shows nothing of what is inside, and is never the same twice', async () => {
    expect(Buffer.from(file).toString('latin1')).not.toContain('morning');
    const other = await seal(bytes('slow morning ☔'), PASSWORD, random);
    expect(other.slice(8, 52)).not.toEqual(file.slice(8, 52));
  });

  it('knows a wrong password from a damaged file', async () => {
    expect(await problemOf(unseal(file, 'quiet river stones'))).toBe('wrong-password');
    expect(await problemOf(unseal(file, ''))).toBe('wrong-password');
    expect(await problemOf(unseal(altered(60), PASSWORD))).toBe('damaged');
    expect(await problemOf(unseal(altered(file.length - 1), PASSWORD))).toBe('damaged');
    expect(await problemOf(unseal(altered(24), PASSWORD))).toBe('damaged'); // the nonce
    expect(await problemOf(unseal(file.slice(0, -1), PASSWORD))).toBe('damaged');
    expect(await problemOf(unseal(file.slice(0, 40), PASSWORD))).toBe('damaged');
  });

  it('turns away other files, later versions and absurd costs before any slow work', async () => {
    const progress = jest.fn();
    const huge = file.slice();
    huge[5] = 30;
    const later = file.slice();
    later[4] = 2;
    expect(await problemOf(unseal(bytes('# just some markdown'), PASSWORD, progress))).toBe('not-an-archive');
    expect(await problemOf(unseal(new Uint8Array(), PASSWORD, progress))).toBe('not-an-archive');
    expect(await problemOf(unseal(later, PASSWORD, progress))).toBe('too-new');
    expect(await problemOf(unseal(huge, PASSWORD, progress))).toBe('damaged');
    expect(progress).not.toHaveBeenCalled();
  });

  it('takes the same password from a keyboard that composes letters differently', async () => {
    const accented = await seal(bytes('x'), 'caf\u00e9 au lait', random);
    expect(await problemOf(unseal(accented, 'cafe\u0301 au lait'))).toBe('none');
  });
});

describe('the contents', () => {
  const good: ArchivedEntry = {
    id: 'a',
    day: '2026-12-22',
    createdAt: '2026-12-22T07:00:00+07:00',
    updatedAt: '2026-12-22T07:00:00+07:00',
    body: 'x',
    mood: null,
    deletedAt: null,
  };
  const decode = async (value: unknown) => decodeContents(bytes(JSON.stringify(value)));
  const wrap = (...list: unknown[]) => ({ format: 1, madeAt: good.createdAt, entries: list, settings: {} });

  it.each([
    ['a missing id', { ...good, id: undefined }],
    ['a day that does not exist', { ...good, day: '2026-02-30' }],
    ['an unreadable time', { ...good, updatedAt: 'yesterday' }],
    ['a weather that does not exist', { ...good, mood: 6 }],
    ['a body that is not text', { ...good, body: null }],
    ['nothing', null],
  ])('refuses the whole archive over an entry with %s', async (_, entry) => {
    expect(await problemOf(decode(wrap(good, entry)))).toBe('damaged');
  });

  it('refuses repeated ids and formats it does not know', async () => {
    expect(await problemOf(decode(wrap(good, good)))).toBe('damaged');
    expect(await problemOf(decode({ ...wrap(good), format: 2 }))).toBe('too-new');
    expect(await problemOf(decode([]))).toBe('damaged');
    expect(await problemOf(decode(wrap(good)))).toBe('none');
  });

  it('skips settings it cannot use, and never takes a lock from an archive', async () => {
    const { settings } = await decode({ ...wrap(), settings: { theme: 'sumi', dayStartHour: 9, lockEnabled: true, nonsense: 1 } });
    expect(settings).toEqual({ theme: 'sumi' });
  });
});

describe('to an archive and back', () => {
  let here: TestDatabase;
  let there: TestDatabase;
  const NOW = { ms: Date.parse('2026-12-22T09:30:00+07:00'), offsetMinutes: 420 };
  beforeEach(async () => {
    here = openTestDatabase();
    there = openTestDatabase();
    await runMigrations(here.db);
    await runMigrations(there.db);
  });
  afterEach(() => {
    here.dispose();
    there.dispose();
  });

  const write = (t: TestDatabase, id: string, body: string, time: string, mood: Mood | null = null) => {
    const updatedAt = `2026-12-${time}:00+07:00`;
    saveEntry(t.db, { id, day: '2026-12-20', createdAt: '2026-12-20T08:00:00+07:00', updatedAt, body, mood }, 'finished');
  };
  const all = (t: TestDatabase) => t.db.select().from(entries).orderBy(entries.id).all();
  const one = (t: TestDatabase, id: string) => all(t).find((row) => row.id === id)!;
  const carry = () => restoreEntries(there.db, loadForArchive(here.db, NOW).entries, NOW);

  it('round trip: a new phone ends up with exactly the same journal', async () => {
    write(here, 'a', 'Slow morning, long #walk.\n\n- 空の色\n- 👩‍👩‍👧 "quotes" \\ tabs\t', '20T08:00', 5);
    write(here, 'b', 'half an emoji \ud83d and \u2028', '21T23:59');
    write(here, 'c', '', '21T08:00', 1);
    write(here, 'd', 'fallen #leaf', '19T08:00', 3);
    dropEntry(here.db, 'd', '2026-12-21T08:00:00+07:00');
    saveSetting(here.db, 'theme', 'sumi');
    saveSetting(here.db, 'lockEnabled', true);

    const file = await seal(encodeContents(loadForArchive(here.db, NOW)), PASSWORD, random);
    const contents = decodeContents(await unseal(file, PASSWORD));
    expect(planRestore(there.db, contents.entries)).toEqual({ added: 4, updated: 0, kept: 0 });
    restoreEntries(there.db, contents.entries, NOW);

    expect(all(there)).toEqual(all(here));
    expect(there.db.select().from(entryTags).all()).toHaveLength(2);
    expect(settingsToRestore(there.db, contents.settings)).toEqual({ theme: 'sumi' });
    expect(planRestore(there.db, contents.entries)).toEqual({ added: 0, updated: 0, kept: 4 }); // twice changes nothing
  });

  it('leaves out the lock, the PIN and the entry being written', () => {
    saveSetting(here.db, 'lockEnabled', true);
    saveEntry(here.db, { id: 'o', day: '2026-12-22', createdAt: '2026-12-22T08:00:00+07:00', updatedAt: '2026-12-22T08:00:00+07:00', body: 'x', mood: null }, 'open');
    expect(here.db.select().from(settingsTable).all()).toHaveLength(2);
    expect(loadForArchive(here.db, NOW).settings).toEqual({});
    expect(ARCHIVED_SETTINGS.filter((key) => /lock|dev|seen|onboarded/i.test(key))).toEqual([]);
  });

  it('settings already chosen here stay', () => {
    saveSetting(there.db, 'theme', 'washi');
    expect(settingsToRestore(there.db, { theme: 'sumi', textSize: 'large' })).toEqual({ textSize: 'large' });
    expect(loadSettings(there.db).theme).toBe('washi');
  });

  it('the later edit wins, whichever side it is on, with its tags', () => {
    write(here, 'a', 'archive later #new', '21T08:00', 4);
    write(there, 'a', 'old #old', '20T08:00', 1);
    write(here, 'b', 'archive earlier', '20T08:00');
    write(there, 'b', 'phone later', '21T08:00');
    write(there, 'c', 'only on the phone', '20T08:00');
    expect(planRestore(there.db, loadForArchive(here.db, NOW).entries)).toEqual({ added: 0, updated: 1, kept: 1 });
    carry();
    expect(all(there).map((row) => row.body)).toEqual(['archive later #new', 'phone later', 'only on the phone']);
    expect(one(there, 'a')).toMatchObject({ mood: 4, wordCount: 3 });
    expect(there.raw.prepare('SELECT name FROM tags').all()).toEqual([{ name: 'new' }]);
  });

  it('compares moments, not text, across time zones', () => {
    write(there, 'a', 'phone', '20T08:00');
    const entry = { ...loadForArchive(there.db, NOW).entries[0]!, body: 'archive', updatedAt: '2026-12-20T02:00:00+00:00' }; // 09:00 in Jakarta
    restoreEntries(there.db, [entry], NOW);
    expect(one(there, 'a').body).toBe('archive');
  });

  it('never makes an entry fall that is still in the journal here', () => {
    write(there, 'a', 'mine', '20T08:00');
    write(here, 'a', 'later, then deleted', '21T08:00');
    dropEntry(here.db, 'a', '2026-12-21T09:00:00+07:00');
    carry();
    expect(one(there, 'a')).toMatchObject({ body: 'later, then deleted', deletedAt: null });
  });

  it('an entry deleted here after it was archived stays in fallen leaves', () => {
    write(here, 'a', 'x', '20T08:00');
    write(there, 'a', 'x', '20T08:00');
    dropEntry(there.db, 'a', '2026-12-21T09:00:00+07:00');
    carry();
    expect(loadFallenLeaves(there.db)).toHaveLength(1);
  });

  it('a leaf whose time ran out in the archive gets its 30 days again', () => {
    write(here, 'a', 'long gone', '20T08:00');
    dropEntry(here.db, 'a', '2026-10-01T09:00:00+07:00');
    carry();
    purgeFallenLeaves(there.db, NOW.ms);
    expect(loadFallenLeaves(there.db).map((leaf) => leaf.body)).toEqual(['long gone']);
  });

  it('brings back all of it or none of it', () => {
    write(here, 'a', 'first', '20T08:00');
    write(here, 'b', 'second', '20T08:00');
    there.raw.exec("CREATE TRIGGER broken BEFORE INSERT ON entries WHEN NEW.id = 'b' BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    expect(carry).toThrow();
    expect(all(there)).toEqual([]);
  });
});
