import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { canUseBiometrics } from '@/lock/phone';
import { isDevBuild } from '@/lock/useScreenGuard';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType, type TextSize } from '@/theme/tokens';
import { Chips } from '@/ui/Chips';
import { softTap } from '@/ui/haptics';
import { woodTap } from '@/device/enso';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { DAY_START_HOURS, LOCK_AFTER_CHOICES } from './definitions';
import { ReminderSettings } from './ReminderSettings';
import { useSettings } from './SettingsProvider';
import { ThemeChips } from './ThemeChips';

const TEXT_SIZES: readonly { value: TextSize; label: string }[] = [
  { value: 'small', label: 'small' },
  { value: 'medium', label: 'medium' },
  { value: 'large', label: 'large' },
];
// Chips hold text, so numbers go in and out as strings.
const DAY_STARTS = DAY_START_HOURS.map((hour) => ({ value: String(hour), label: hour === 0 ? 'midnight' : `0${hour}:00` }));
const LOCK_AFTER = LOCK_AFTER_CHOICES.map((seconds) => ({
  value: String(seconds),
  label: seconds === 0 ? 'at once' : seconds === 60 ? '1 minute' : `${seconds / 60} minutes`,
}));

export function SettingsScreen() {
  const { colors, writing } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { settings, update } = useSettings();
  const biometrics = useCanUseBiometrics();
  const label = (text: string) => <Text style={[uiType.label, { color: colors.stone }]}>{text}</Text>;

  return (
    <Screen title="settings">
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}>
        <Group>
          {label('theme')}
          <ThemeChips />
        </Group>
        <Group>
          {label('size of your writing')}
          <Chips label="size of your writing" choices={TEXT_SIZES} chosen={settings.textSize} onChoose={(value) => update('textSize', value)} />
          <Text style={[writing, { color: colors.ink }]}>slow morning, long walk.</Text>
        </Group>
        <Group>
          {label('a new day starts at')}
          <Chips
            label="a new day starts at"
            choices={DAY_STARTS}
            chosen={String(settings.dayStartHour)}
            onChoose={(value) => update('dayStartHour', Number(value))}
          />
          {settings.dayStartHour > 0 && label('what you write before then belongs to the day before. earlier entries stay where they are.')}
        </Group>
        <View>
          <ToggleRow
            label="a soft tap when an entry closes"
            on={settings.haptics}
            onChange={(on) => {
              update('haptics', on);
              if (on) softTap();
            }}
          />
          <ToggleRow
            label="the sound of a wooden block"
            on={settings.sound}
            onChange={(on) => {
              update('sound', on);
              if (on) woodTap();
            }}
          />
        </View>
        <ReminderSettings />
        <Group>
          <ToggleRow label="lock ensō" on={settings.lockEnabled} onChange={(on) => router.push(on ? '/pin' : '/pin?off=1')} />
          {settings.lockEnabled ? (
            <>
              {biometrics && (
                <ToggleRow label="fingerprint or face" on={settings.lockBiometrics} onChange={(on) => update('lockBiometrics', on)} />
              )}
              {label('lock after leaving for')}
              <Chips
                label="lock after leaving for"
                choices={LOCK_AFTER}
                chosen={String(settings.lockAfterSeconds)}
                onChoose={(value) => update('lockAfterSeconds', Number(value))}
              />
              <TextButton label="change the pin" onPress={() => router.push('/pin')} />
            </>
          ) : (
            label('opens with your fingerprint, your face or six digits.')
          )}
        </Group>
        <View>
          <TextButton label="make an archive" onPress={() => router.push('/archive')} />
          <TextButton label="bring back an archive" onPress={() => router.push('/restore')} />
          {label('one encrypted file with everything in it, the only backup ensō has.')}
        </View>
        <TextButton label="erase everything" onPress={() => router.push('/erase')} />
        {isDevBuild && (
          <ToggleRow label="allow screenshots (dev only)" on={settings.devScreenshots} onChange={(on) => update('devScreenshots', on)} />
        )}
      </ScrollView>
    </Screen>
  );
}

const Group = ({ children }: { children: ReactNode }) => <View style={styles.group}>{children}</View>;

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
