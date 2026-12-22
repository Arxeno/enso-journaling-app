import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { mayNotify } from '@/device/enso';
import { useTheme } from '@/theme/ThemeProvider';
import { space, uiType } from '@/theme/tokens';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { useSettings } from './SettingsProvider';

const DAY = 24 * 60;
const two = (n: number) => String(n).padStart(2, '0');

/** R1: one gentle reminder a day, off unless asked for. */
export function ReminderSettings() {
  const { colors } = useTheme();
  const { settings, update } = useSettings();
  const { reminderEnabled, reminderMinutes } = settings;
  const [refused, setRefused] = useState(false);

  const toggle = async (on: boolean) => {
    setRefused(false);
    if (on && !(await mayNotify())) setRefused(true);
    else update('reminderEnabled', on);
  };
  const move = (by: number) => update('reminderMinutes', (reminderMinutes + by + DAY) % DAY);
  const step = (amount: string, by: number) => (
    <View style={styles.step}>
      <TextButton label={`${amount} earlier`} onPress={() => move(-by)} />
      <TextButton label={`${amount} later`} onPress={() => move(by)} />
    </View>
  );

  return (
    <View style={styles.group}>
      <ToggleRow label="a quiet reminder each day" on={reminderEnabled} onChange={(on) => void toggle(on)} />
      {reminderEnabled && (
        <>
          <Text accessibilityLiveRegion="polite" style={[uiType.heading, { color: colors.ink }]}>
            {`at ${two(Math.floor(reminderMinutes / 60))}:${two(reminderMinutes % 60)}`}
          </Text>
          {step('an hour', 60)}
          {step('5 minutes', 5)}
          <Text style={[uiType.label, { color: colors.stone }]}>it makes no sound, and may come a few minutes late.</Text>
        </>
      )}
      {refused && (
        <View>
          <Text accessibilityLiveRegion="polite" style={[uiType.label, { color: colors.ink }]}>
            android isn’t letting ensō show notifications. you can allow them in the phone’s settings.
          </Text>
          <TextButton label="open the phone’s settings" onPress={() => void Linking.openSettings()} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.s },
  step: { flexDirection: 'row', justifyContent: 'space-between' },
});
