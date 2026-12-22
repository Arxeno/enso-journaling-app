import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';

import { ChoosePin } from './ChoosePin';
import { pinVault } from './phone';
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
  const [known, setKnown] = useState(!settings.lockEnabled);
  const [failed, setFailed] = useState(false);

  const leave = useCallback(
    (announcement: string) => {
      AccessibilityInfo.announceForAccessibility(announcement);
      if (router.canGoBack()) router.back();
      else router.replace('/settings');
    },
    [router],
  );

  const letIn = useCallback(() => {
    if (off === undefined) {
      setKnown(true);
      return;
    }
    try {
      // The lock goes first: a leftover PIN is harmless, a lock without one is not.
      update('lockEnabled', false);
    } catch {
      setFailed(true);
      return;
    }
    void pinVault.removePin().catch(() => {});
    leave('the lock is off');
  }, [off, update, leave]);

  return (
    <Screen title="lock">
      {known ? <ChoosePin onSet={() => leave('the pin is set')} /> : <Unlock title="first, is it you?" onLetIn={letIn} />}
      {failed && <Text style={[uiType.label, styles.failed, { color: colors.ink }]}>the lock is still on. go back and try again.</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  failed: { textAlign: 'center', paddingHorizontal: space.page, paddingBottom: space.xl },
});
