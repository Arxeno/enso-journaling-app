import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';

import { pinVault } from './phone';
import { PinEntry } from './PinEntry';
import { Unlock } from './Unlock';

/**
 * Turns the lock on, changes its PIN, or (with `?off=1`) turns it off. While the
 * lock is on, whoever is here has to show who they are first: the phone may have
 * been handed over with the journal open, and a link can open this screen too.
 */
export function PinScreen() {
  const { colors } = useTheme();
  const { off } = useLocalSearchParams<{ off?: string }>();
  const router = useRouter();
  const { settings, update } = useSettings();
  const [step, setStep] = useState<'who' | 'choose' | 'repeat'>(settings.lockEnabled ? 'who' : 'choose');
  const [note, setNote] = useState('');
  const chosen = useRef('');

  const leave = useCallback(
    (announcement: string) => {
      AccessibilityInfo.announceForAccessibility(announcement);
      if (router.canGoBack()) router.back();
      else router.replace('/settings');
    },
    [router],
  );

  const known = useCallback(() => {
    if (off === undefined) {
      setStep('choose');
      return;
    }
    try {
      // The lock goes first: a leftover PIN is harmless, a lock without one is not.
      update('lockEnabled', false);
    } catch {
      setNote('the lock is still on. go back and try again.');
      return;
    }
    void pinVault.removePin().catch(() => {});
    leave('the lock is off');
  }, [off, update, leave]);

  const choose = (pin: string) => {
    chosen.current = pin;
    setNote('');
    setStep('repeat');
  };
  const repeat = async (pin: string) => {
    if (pin !== chosen.current) {
      setNote('those two were different. choose again.');
      setStep('choose');
      return;
    }
    try {
      await pinVault.setPin(pin);
      update('lockEnabled', true);
    } catch {
      setNote('the pin couldn’t be kept. try again.');
      setStep('choose');
      return;
    }
    leave('the pin is set');
  };

  return (
    <Screen title="lock">
      {step === 'who' && (
        <>
          <Unlock title="first, is it you?" onLetIn={known} />
          {note !== '' && <Text style={[uiType.label, styles.warning, { color: colors.ink }]}>{note}</Text>}
        </>
      )}
      {step === 'choose' && <PinEntry key="choose" title="choose six digits." note={note} onPin={choose} />}
      {step === 'repeat' && <PinEntry key="repeat" title="once more." note="" onPin={repeat} />}
      {step !== 'who' && (
        <Text style={[uiType.label, styles.warning, { color: colors.stone }]}>
          keep it somewhere safe. a forgotten pin can’t be recovered, and starting over erases the journal on this phone. an archive is the only way to get it back.
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  warning: { textAlign: 'center', paddingHorizontal: space.page, paddingBottom: space.xl },
});
