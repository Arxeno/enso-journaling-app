import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { useLockStatus } from './LockProvider';
import { Unlock } from './Unlock';

/**
 * Stands in front of every screen, whichever link or route opened it.
 *
 * Opened locked, the journal isn't even loaded until the owner is let in. Locked
 * later, its screens stay alive underneath: closing them could lose words that
 * haven't been saved yet.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const status = useLockStatus();
  const shut = status !== 'open';
  const [loaded, setLoaded] = useState(!shut);
  if (!shut && !loaded) setLoaded(true);

  return (
    <View style={[styles.fill, { backgroundColor: colors.paper }]}>
      {loaded && (
        <View
          style={[styles.fill, { pointerEvents: shut ? 'none' : 'auto' }]}
          importantForAccessibility={shut ? 'no-hide-descendants' : 'auto'}
        >
          {children}
        </View>
      )}
      {shut && (
        <View testID="cover" style={[StyleSheet.absoluteFill, { backgroundColor: colors.paper }]}>
          {status === 'locked' && <LockScreen />}
        </View>
      )}
    </View>
  );
}

function LockScreen() {
  useEffect(() => {
    // Otherwise the keyboard would go on typing into the page underneath.
    Keyboard.dismiss();
    // Back leaves the app instead of moving between the hidden screens.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => back.remove();
  }, []);
  return <Unlock title="your journal is resting." askOnReturn />;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
