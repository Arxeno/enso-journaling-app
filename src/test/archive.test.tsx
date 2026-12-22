import { saveEntry } from '@/journal/entriesRepo';
import { loadSettings, saveSetting } from '@/settings/repo';

import {
  control,
  exec,
  fill,
  mockOutside,
  openApp,
  pageText,
  press,
  rows,
  setUpApp,
  tearDownApp,
  testDb,
  type,
  visibleText,
  wait,
} from './app';

const PASSWORD = 'quiet river stone';

beforeEach(() => setUpApp(new Date(2026, 11, 22, 9, 30)));
afterEach(tearDownApp);

const add = (id: string, body: string) =>
  saveEntry(testDb(), { id, day: '2026-12-20', createdAt: '2026-12-20T08:00:00+07:00', updatedAt: '2026-12-20T08:00:00+07:00', body, mood: 5 }, 'finished');
/** Making the key takes many short turns, so the screen can keep up. */
const letItWork = async () => {
  for (let i = 0; i < 2000 && /sealing|opening/.test(visibleText()); i++) await wait(1);
};
const makeArchive = async (how = 'save to a folder') => {
  await press('settings');
  await press('make an archive');
  await fill('a password', PASSWORD);
  await fill('once more', PASSWORD);
  await press(how);
  await letItWork();
};
const saved = () => mockOutside.files.get('content://documents/enso_2026-12-22.enso') as Uint8Array;
const openArchive = async (password: string) => {
  await press('settings');
  await press('bring back an archive');
  await press('choose an archive');
  await fill('its password', password);
  await press('open it');
  await letItWork();
};
/** A phone with nothing on it, and the archive at hand. */
const newPhone = async () => {
  const chosen = { name: 'enso_2026-12-22.enso', bytes: saved() };
  await tearDownApp();
  await setUpApp(new Date(2026, 11, 22, 9, 30));
  mockOutside.chosen = chosen;
  await openApp();
};

it('saves the journal to a folder and brings it back on a new phone', async () => {
  add('a', 'slow #walk');
  saveSetting(testDb(), 'theme', 'sumi');
  await openApp();
  await type('today’s words'); // not yet saved when leaving the page
  await makeArchive();
  expect(visibleText()).toContain('saved and checked: enso_2026-12-22.enso, 2 entries.');
  const before = rows();

  await newPhone();
  await openArchive(PASSWORD);
  expect(visibleText()).toContain('made tuesday, 22 december 2026, with 2 entries. 2 new here.');
  expect(rows()).toEqual([]); // not before being asked
  await press('bring them back');
  expect(visibleText()).toContain('done. 2 entries brought back.');
  expect(rows()).toEqual(before);
  expect(loadSettings(testDb()).theme).toBe('sumi');
  expect([...mockOutside.files.keys()]).toEqual([]); // no copy left behind
});

it('says clearly that the password is wrong, changes nothing, and lets you try again', async () => {
  add('a', 'secret');
  await openApp();
  await makeArchive();
  await newPhone();
  await openArchive('quiet river stoned');
  expect(visibleText()).toContain('that password doesn’t open this archive. nothing was changed.');
  expect(rows()).toEqual([]);
  await fill('its password', PASSWORD);
  await press('open it');
  await letItWork();
  await press('bring them back');
  expect(rows()).toHaveLength(1);
});

it('tells a damaged file and a wrong file apart from a wrong password', async () => {
  add('a', 'secret');
  await openApp();
  await makeArchive();
  await newPhone();
  const { name, bytes } = mockOutside.chosen!;
  mockOutside.chosen = { name, bytes: bytes.slice(0, -5) };
  await openArchive(PASSWORD);
  expect(visibleText()).toContain('this archive is damaged');
  mockOutside.chosen = { name: 'cat.jpg', bytes: new Uint8Array([0xff, 0xd8]) };
  await press('choose another');
  expect(visibleText()).toContain('that isn’t an ensō archive.');
});

it('asks for a long enough password, twice the same', async () => {
  await openApp();
  await press('settings');
  await press('make an archive');
  await fill('a password', 'short');
  await press('save to a folder');
  expect(visibleText()).toContain('at least 8 characters');
  await fill('a password', PASSWORD);
  await fill('once more', 'quiet river stome');
  await press('save to a folder');
  expect(visibleText()).toContain('those two passwords are different.');
  expect(mockOutside.files.size).toBe(0);
});

it('never claims an archive that was not written whole', async () => {
  await openApp();
  mockOutside.folderCutsShort = true;
  await makeArchive();
  expect(visibleText()).toContain('there is no new archive');
  expect(saved()).toBeUndefined();
});

it('refuses to make an archive that could not be brought back', async () => {
  add('a', 'secret');
  exec("UPDATE entries SET day = 'someday'");
  await openApp();
  await makeArchive();
  expect(visibleText()).toContain('there is no new archive');
  expect(saved()).toBeUndefined();
});

it('backing out of choosing a folder or a file changes nothing', async () => {
  await openApp();
  mockOutside.folder = null;
  await makeArchive();
  expect(visibleText()).not.toMatch(/saved|didn’t work/);
  expect(control('save to a folder')).toBeDefined();
  await press('back');
  await press('bring back an archive');
  await press('choose an archive');
  expect(visibleText()).not.toMatch(/isn’t|didn’t work/);
});

it('can be sent to an app instead', async () => {
  await openApp();
  await makeArchive('send to an app');
  expect(mockOutside.shared).toMatchObject([{ name: 'enso_2026-12-22.enso', mimeType: 'application/octet-stream' }]);
});

it('a failure while bringing back leaves the journal as it was', async () => {
  add('a', 'secret');
  await openApp();
  await makeArchive();
  await newPhone();
  await openArchive(PASSWORD);
  exec("CREATE TRIGGER broken BEFORE INSERT ON entries BEGIN SELECT RAISE(ABORT, 'disk full'); END");
  await press('bring them back');
  expect(visibleText()).toContain('nothing was changed');
  expect(control('bring them back')).toBeDefined();
});

it('the open page shows the later edit an archive brought', async () => {
  await openApp();
  await type('first words');
  await wait(500);
  const { updatedAt } = rows()[0]!;
  exec(`UPDATE entries SET body = 'later words', updated_at = '${updatedAt.replace('09:30', '09:31')}'`);
  await makeArchive();
  mockOutside.chosen = { name: 'x.enso', bytes: saved() };
  exec(`UPDATE entries SET body = 'first words', updated_at = '${updatedAt}'`);
  await press('back');
  await press('bring back an archive');
  await press('choose an archive');
  await fill('its password', PASSWORD);
  await press('open it');
  await letItWork();
  expect(visibleText()).toContain('1 with a later edit than yours, which it will replace');
  await press('bring them back');
  await press('back');
  await press('back');
  expect(pageText()).toBe('later words');
});
