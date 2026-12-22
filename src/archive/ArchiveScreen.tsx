import { getRandomBytes } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useDb } from '@/db/DatabaseContext';
import { systemClock } from '@/journal/time';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { loadForArchive } from './archiveRepo';
import { PASSWORD_MIN, seal } from './container';
import { decodeContents, encodeContents } from './contents';
import { saveArchive, shareArchive } from './files';
import { PasswordInput } from './PasswordInput';
import { entriesCount, percent } from './words';

/** S4: the whole journal in one file only its password opens. The only backup there is. */
export function ArchiveScreen() {
  const { colors } = useTheme();
  const db = useDb();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [shown, setShown] = useState(false);
  const [status, setStatus] = useState('');
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  const change = (set: (value: string) => void) => (value: string) => {
    setStatus('');
    set(value);
  };

  const make = async (how: 'save' | 'share') => {
    if (busy.current) return;
    if ([...password].length < PASSWORD_MIN) {
      setStatus(`at least ${PASSWORD_MIN} characters. a few words together work well.`);
      return;
    }
    if (password !== again) {
      setStatus('those two passwords are different.');
      return;
    }
    busy.current = true;
    setWorking(true);
    Keyboard.dismiss();
    setStatus('sealing.');
    try {
      const now = systemClock();
      const contents = loadForArchive(db, now);
      const bytes = encodeContents(contents);
      // The same checks as when bringing it back: better to fail now than on the day it's needed.
      decodeContents(bytes);
      const archive = await seal(bytes, password, getRandomBytes, (done) => setStatus(`sealing. ${percent(done)}`));
      const name = `enso_${contents.madeAt.slice(0, 10)}.enso`;
      setStatus('');
      if (how === 'share') await shareArchive(name, archive);
      else if (await saveArchive(name, archive)) setStatus(`saved and checked: ${name}, ${entriesCount(contents.entries.length)}.`);
    } catch {
      setStatus('that didn’t work, and there is no new archive. try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };

  return (
    <Screen title="make an archive">
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={[uiType.body, { color: colors.ink }]}>
            everything you’ve written, fallen leaves too, in one file that only your password opens. it’s the only backup ensō has, so keep a
            copy somewhere other than this phone.
          </Text>
          <View style={styles.passwords}>
            <PasswordInput label="a password" value={password} onChange={change(setPassword)} shown={shown} editable={!working} />
            <PasswordInput label="once more" value={again} onChange={change(setAgain)} shown={shown} editable={!working} />
            <ToggleRow label="show the password" on={shown} onChange={setShown} />
            <Text style={[uiType.label, { color: colors.stone }]}>without it nobody can open the archive, not even you. write it down.</Text>
          </View>
          <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.status, { color: colors.ink }]}>
            {status}
          </Text>
          {!working && (
            <View style={styles.actions}>
              <TextButton label="save to a folder" strong onPress={() => void make('save')} />
              <TextButton label="send to an app" onPress={() => void make('share')} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.page, paddingTop: space.m, paddingBottom: space.xl, gap: space.l },
  passwords: { gap: space.s },
  status: { minHeight: uiType.label.lineHeight },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl },
});
