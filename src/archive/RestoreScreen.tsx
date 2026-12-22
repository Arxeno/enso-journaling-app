import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DatabaseContext';
import { dayLabel, systemClock } from '@/journal/time';
import type { SettingKey, Settings } from '@/settings/definitions';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { planRestore, restoreEntries, settingsToRestore, type RestoreCounts } from './archiveRepo';
import { ArchiveError, assertArchive, unseal, type ArchiveProblem } from './container';
import { decodeContents, type ArchiveContents } from './contents';
import { pickArchive, type PickedArchive } from './files';
import { PasswordInput } from './PasswordInput';
import { entriesCount, percent } from './words';

const PROBLEMS: Record<ArchiveProblem, string> = {
  'not-an-archive': 'that isn’t an ensō archive.',
  'too-new': 'a newer ensō made this archive. update this one first.',
  'wrong-password': 'that password doesn’t open this archive. nothing was changed.',
  damaged: 'this archive is damaged and can’t be opened. nothing was changed. try another copy.',
};
const explain = (e: unknown) => (e instanceof ArchiveError ? PROBLEMS[e.problem] : 'that didn’t work. nothing was changed.');

/** S4: choose a file, give its password, see what it would change, then let it. */
export function RestoreScreen() {
  const { colors } = useTheme();
  const db = useDb();
  const { update } = useSettings();
  const [file, setFile] = useState<PickedArchive | null>(null);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [opened, setOpened] = useState<{ contents: ArchiveContents; counts: RestoreCounts } | null>(null);
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  const attempt = async (work: () => Promise<void> | void) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setStatus('');
    try {
      await work();
    } catch (e) {
      setStatus(explain(e));
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  const choose = () =>
    attempt(async () => {
      const picked = await pickArchive();
      if (!picked) return;
      setFile(null);
      setOpened(null);
      setPassword('');
      assertArchive(picked.bytes);
      setFile(picked);
    });
  const open = () =>
    attempt(async () => {
      Keyboard.dismiss();
      setStatus('opening.');
      const contents = decodeContents(await unseal(file!.bytes, password, (done) => setStatus(`opening. ${percent(done)}`)));
      setPassword('');
      setOpened({ contents, counts: planRestore(db, contents.entries) });
      setStatus('');
    });
  const restore = () =>
    attempt(() => {
      const { contents, counts } = opened!;
      restoreEntries(db, contents.entries, systemClock());
      setOpened(null);
      setFile(null);
      setStatus(`done. ${entriesCount(counts.added + counts.updated)} brought back.`);
      // The writing is safe by now; a setting that fails is no reason to say otherwise.
      try {
        for (const [key, value] of Object.entries(settingsToRestore(db, contents.settings))) update(key as SettingKey, value as Settings[SettingKey]);
      } catch {
        // It can be chosen again by hand.
      }
    });

  return (
    <Screen title="bring back an archive">
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={[uiType.body, { color: colors.ink }]}>
            {opened ? describe(opened.contents, opened.counts) : 'an archive is added to what is already here. nothing on this phone is removed.'}
          </Text>
          {file && !opened && (
            <View style={styles.password}>
              <Text style={[uiType.label, { color: colors.stone }]}>{file.name}</Text>
              <PasswordInput
                label="its password"
                value={password}
                onChange={(value) => {
                  setStatus('');
                  setPassword(value);
                }}
                shown={shown}
                editable={!working}
              />
              <ToggleRow label="show the password" on={shown} onChange={setShown} />
            </View>
          )}
          <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.status, { color: colors.ink }]}>
            {status}
          </Text>
          {!working && (
            <View style={styles.actions}>
              {opened && opened.counts.added + opened.counts.updated > 0 && <TextButton label="bring them back" strong onPress={() => void restore()} />}
              {file && !opened && password !== '' && <TextButton label="open it" strong onPress={() => void open()} />}
              <TextButton label={file ? 'choose another' : 'choose an archive'} strong={!file} onPress={() => void choose()} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** "made tuesday, 22 december 2026, with 12 entries. 3 are new here, …" */
function describe({ madeAt, entries }: ArchiveContents, { added, updated, kept }: RestoreCounts): string {
  const made = `made ${dayLabel(madeAt.slice(0, 10), '')}, with ${entriesCount(entries.length)}.`;
  if (added + updated === 0) return `${made} everything in it is already here.`;
  const parts = [
    added > 0 && `${added} new here`,
    updated > 0 && `${updated} with a later edit than yours, which it will replace`,
    kept > 0 && `${kept} already here and left alone`,
  ].filter((part) => part !== false);
  return `${made} ${parts.join(' · ')}.`;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.page, paddingTop: space.m, paddingBottom: space.xl, gap: space.l },
  password: { gap: space.s },
  status: { minHeight: uiType.label.lineHeight },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl },
});
