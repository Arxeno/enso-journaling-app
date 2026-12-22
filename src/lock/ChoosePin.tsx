import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';

import { pinVault } from './phone';
import { PinEntry } from './PinEntry';

/** A new PIN, typed twice. Keeps it and turns the lock on before calling `onSet`. */
export function ChoosePin({ onSet }: { onSet: () => void }) {
  const { colors } = useTheme();
  const { update } = useSettings();
  const [repeating, setRepeating] = useState(false);
  const [note, setNote] = useState('');
  const chosen = useRef('');

  const startAgain = (why: string) => {
    setNote(why);
    setRepeating(false);
  };
  const choose = (pin: string) => {
    chosen.current = pin;
    setNote('');
    setRepeating(true);
  };
  const repeat = async (pin: string) => {
    if (pin !== chosen.current) {
      startAgain('those two were different. choose again.');
      return;
    }
    try {
      await pinVault.setPin(pin);
      update('lockEnabled', true);
    } catch {
      startAgain('the pin couldn’t be kept. try again.');
      return;
    }
    onSet();
  };

  return (
    <View style={styles.fill}>
      {repeating ? (
        <PinEntry key="repeat" title="once more." note="" onPin={repeat} />
      ) : (
        <PinEntry key="choose" title="choose six digits." note={note} onPin={choose} />
      )}
      <Text style={[uiType.label, styles.warning, { color: colors.stone }]}>
        keep it somewhere safe. a forgotten pin can’t be recovered, and starting over erases the journal on this phone. an archive is the only
        way to get it back.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  warning: { textAlign: 'center', paddingHorizontal: space.page, paddingBottom: space.xl },
});
