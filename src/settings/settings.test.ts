import { runMigrations } from '@/db/migrate';
import { settings as settingsTable } from '@/db/schema';
import { openTestDatabase, type TestDatabase } from '@/test/nodeSqlite';

import { DEFAULT_SETTINGS, parseSettings, serializeSetting } from './definitions';
import { loadSettings, saveSetting } from './repo';

describe('parseSettings', () => {
  it('returns the defaults when nothing is stored', () => {
    expect(parseSettings([])).toEqual(DEFAULT_SETTINGS);
  });

  it('defaults match the PRD: system theme, midnight, haptics on, sound off, lock off, 1 minute', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      theme: 'system',
      dayStartHour: 0,
      haptics: true,
      sound: false,
      lockEnabled: false,
      lockAfterSeconds: 60,
    });
  });

  it('reads stored JSON values', () => {
    const s = parseSettings([
      { key: 'theme', value: '"sumi"' },
      { key: 'dayStartHour', value: '4' },
      { key: 'haptics', value: 'false' },
    ]);
    expect(s).toMatchObject({ theme: 'sumi', dayStartHour: 4, haptics: false });
  });

  it('ignores unknown keys, broken JSON and out-of-range values', () => {
    const s = parseSettings([
      { key: 'nonsense', value: '1' },
      { key: 'theme', value: 'sumi' }, // not JSON
      { key: 'dayStartHour', value: '9' }, // later than 05:00
      { key: 'textSize', value: '"huge"' },
    ]);
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it('refuses to store an invalid value', () => {
    expect(() => serializeSetting('dayStartHour', 7)).toThrow();
    expect(serializeSetting('theme', 'washi')).toBe('"washi"');
  });
});

describe('settings repo', () => {
  let t: TestDatabase;
  beforeEach(async () => {
    t = openTestDatabase();
    await runMigrations(t.db);
  });
  afterEach(() => t.dispose());

  it('saves and reloads, overwriting earlier values', () => {
    saveSetting(t.db, 'theme', 'sumi');
    saveSetting(t.db, 'theme', 'washi');
    saveSetting(t.db, 'dayStartHour', 3);
    expect(loadSettings(t.db)).toMatchObject({ theme: 'washi', dayStartHour: 3 });
    expect(t.db.select().from(settingsTable).all()).toHaveLength(2);
  });
});
