import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { TextButton } from '@/ui/TextButton';

import { useLock } from './LockProvider';
import { askBiometrics, canUseBiometrics, pinVault } from './phone';
import { PinEntry } from './PinEntry';

interface UnlockProps {
  title: string;
  /** After the lock itself has let the owner in. */
  onLetIn?: () => void;
  /**
   * Bring the fingerprint prompt up again when the app comes back. Only for the lock
   * itself: from a screen underneath it, one touch would answer both questions.
   */
  askOnReturn?: boolean;
}

/** Asks who is there: a fingerprint or face if there is one, and always the PIN. */
export function Unlock({ title, onLetIn, askOnReturn = false }: UnlockProps) {
  const { colors } = useTheme();
  const lock = useLock();
  const { lockBiometrics } = useSettings().settings;
  const [note, setNote] = useState('');
  const [forgotten, setForgotten] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const secondsLeft = useSecondsLeft(waitUntil);

  // An earlier wait still counts after the app is closed and opened again.
  useEffect(() => {
    let mounted = true;
    pinVault
      .waitMs()
      .then((ms) => {
        if (mounted && ms > 0) setWaitUntil(Date.now() + ms);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const letIn = useCallback(() => {
    lock.letIn();
    onLetIn?.();
  }, [lock, onLetIn]);
  const { available, ask } = useBiometrics(lockBiometrics, askOnReturn, title, letIn);

  const tryPin = async (pin: string) => {
    setNote('');
    try {
      const check = await pinVault.check(pin);
      if (check.result === 'right') {
        letIn();
      } else if (check.result === 'missing') {
        setNote('ensō can’t read its pin any more.');
        setForgotten(true);
      } else {
        if (check.result === 'wrong') setNote('that’s not the pin.');
        if (check.waitMs > 0) setWaitUntil(Date.now() + check.waitMs);
      }
    } catch {
      setNote('that couldn’t be checked. try again.');
    }
  };

  const waiting = secondsLeft > 0;
  return (
    <View style={styles.fill}>
      <PinEntry title={title} note={waiting ? `too many tries. wait ${duration(secondsLeft)}.` : note} disabled={waiting} onPin={tryPin} />
      <View style={styles.foot}>
        {available && <TextButton label="use fingerprint or face" onPress={() => void ask()} />}
        {forgotten ? (
          <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.help, { color: colors.stone }]}>
            a pin can’t be recovered, by anyone. if your fingerprint or face can’t open ensō either, the only way back in is to
            clear its storage in android’s settings. that erases the journal on this phone. an archive can bring it back, if you made one.
          </Text>
        ) : (
          <TextButton label="forgot the pin" onPress={() => setForgotten(true)} />
        )}
      </View>
    </View>
  );
}

/**
 * Asks once when this appears and, if wanted, each time the app comes back to it. The
 * prompt can itself send the app away for a moment; that return doesn't count, or
 * refusing it would only bring it up again.
 */
function useBiometrics(wanted: boolean, askOnReturn: boolean, title: string, onSuccess: () => void) {
  const [available, setAvailable] = useState(false);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const recognised = await askBiometrics(title);
    asking.current = false;
    if (!recognised) return;
    void pinVault.forgive().catch(() => {});
    onSuccess();
  }, [title, onSuccess]);

  // The latest version, so a new callback doesn't bring the prompt up again.
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  }, [ask]);

  useEffect(() => {
    if (!wanted) return;
    let mounted = true;
    const start = async () => {
      const can = await canUseBiometrics();
      if (!mounted) return;
      setAvailable(can);
      if (can) await latest.current();
    };
    void start();
    let left = false;
    const change = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        left = !asking.current;
      } else if (left && askOnReturn) {
        left = false;
        void start();
      }
    });
    return () => {
      mounted = false;
      change.remove();
    };
  }, [wanted, askOnReturn]);

  return { available: wanted && available, ask };
}

function useSecondsLeft(until: number): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const count = () => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) clearInterval(timer);
    };
    const timer = setInterval(count, 1000);
    count();
    return () => clearInterval(timer);
  }, [until]);
  return left;
}

function duration(seconds: number): string {
  if (seconds <= 60) return seconds === 1 ? '1 second' : `${seconds} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  foot: { alignItems: 'center', paddingHorizontal: space.page, paddingBottom: space.xl },
  help: { textAlign: 'center', paddingTop: space.s },
});
