import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { canUseBiometrics } from '@/lock/phone';
import { isDevBuild } from '@/lock/useScreenGuard';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { Chips } from '@/ui/Chips';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { useSettings } from './SettingsProvider';

/** Labels for LOCK_AFTER_CHOICES. */
const LOCK_AFTER = [
  { value: '0', label: 'at once' },
  { value: '60', label: '1 minute' },
  { value: '300', label: '5 minutes' },
  { value: '900', label: '15 minutes' },
] as const;

export function SettingsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { settings, update } = useSettings();
  const biometrics = useCanUseBiometrics();

  return (
    <Screen title="settings">
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
        <View style={styles.group}>
          <ToggleRow label="lock ensō" on={settings.lockEnabled} onChange={(on) => router.push(on ? '/pin' : '/pin?off=1')} />
          {settings.lockEnabled ? (
            <>
              {biometrics && (
                <ToggleRow label="fingerprint or face" on={settings.lockBiometrics} onChange={(on) => update('lockBiometrics', on)} />
              )}
              <Text style={[uiType.label, { color: colors.stone }]}>lock after leaving for</Text>
              <Chips
                label="lock after leaving for"
                choices={LOCK_AFTER}
                chosen={String(settings.lockAfterSeconds) as (typeof LOCK_AFTER)[number]['value']}
                onChoose={(value) => update('lockAfterSeconds', Number(value))}
              />
              <TextButton label="change the pin" onPress={() => router.push('/pin')} />
            </>
          ) : (
            <Text style={[uiType.label, { color: colors.stone }]}>opens with your fingerprint, your face or six digits.</Text>
          )}
        </View>
        <View>
          <TextButton label="make an archive" onPress={() => router.push('/archive')} />
          <TextButton label="bring back an archive" onPress={() => router.push('/restore')} />
          <Text style={[uiType.label, { color: colors.stone }]}>one encrypted file with everything in it, the only backup ensō has.</Text>
        </View>
        {isDevBuild && (
          <ToggleRow label="allow screenshots (dev only)" on={settings.devScreenshots} onChange={(on) => update('devScreenshots', on)} />
        )}
      </ScrollView>
    </Screen>
  );
}

function useCanUseBiometrics(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    let mounted = true;
    void canUseBiometrics().then((value) => {
      if (mounted) setCan(value);
    });
    return () => {
      mounted = false;
    };
  }, []);
  return can;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.page, paddingTop: space.m, gap: space.xl },
  group: { gap: space.s },
});
