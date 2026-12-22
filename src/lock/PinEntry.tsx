import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { GLYPH_STROKE, space, uiType } from '@/theme/tokens';

import { PIN_LENGTH } from './PinVault';

interface PinEntryProps {
  title: string;
  /** What just happened, under the dots. */
  note: string;
  disabled?: boolean;
  /** Called with all six digits. The dots empty again once it has finished. */
  onPin: (pin: string) => Promise<void> | void;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/** Six dots and Ensō's own number pad, so no keyboard app ever sees the PIN. */
export function PinEntry({ title, note, disabled = false, onPin }: PinEntryProps) {
  const { colors } = useTheme();
  // The ref is what counts: quick taps can arrive before the dots are drawn again.
  const typed = useRef('');
  const [count, setCount] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const change = (digits: string) => {
    typed.current = digits;
    if (mounted.current) setCount(digits.length);
  };
  const press = async (digit: string) => {
    if (disabled || typed.current.length >= PIN_LENGTH) return;
    change(typed.current + digit);
    if (typed.current.length < PIN_LENGTH) return;
    try {
      await onPin(typed.current);
    } finally {
      change('');
    }
  };
  const erase = () => {
    if (typed.current.length < PIN_LENGTH) change(typed.current.slice(0, -1));
  };

  return (
    <View style={styles.fill}>
      <Text accessibilityRole="header" style={[uiType.body, { color: colors.ink }]}>
        {title}
      </Text>
      <View accessible accessibilityLabel={`${count} of ${PIN_LENGTH} digits`} accessibilityLiveRegion="polite" style={styles.dots}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View key={i} style={[styles.dot, { borderColor: colors.stone }, i < count && { backgroundColor: colors.ink, borderColor: colors.ink }]} />
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.note, { color: colors.ink }]}>
        {note}
      </Text>
      <View>
        {ROWS.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((digit) => (
              <Key key={digit} label={digit} disabled={disabled} onPress={() => void press(digit)} />
            ))}
          </View>
        ))}
        <View style={styles.row}>
          <View style={styles.key} />
          <Key label="0" disabled={disabled} onPress={() => void press('0')} />
          <Key label="erase" disabled={disabled} onPress={erase} />
        </View>
      </View>
    </View>
  );
}

function Key({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.hairline }]}
    >
      <Text style={[label.length === 1 ? uiType.heading : uiType.label, { color: disabled ? colors.stone : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

const KEY = 72;

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: space.m, paddingTop: space.l, paddingBottom: space.m },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: GLYPH_STROKE },
  // Holds its line when empty, so the pad never moves under a finger.
  note: { minHeight: uiType.label.lineHeight * 2, textAlign: 'center', paddingHorizontal: space.page },
  row: { flexDirection: 'row', gap: space.m },
  key: { width: KEY, height: KEY, borderRadius: KEY / 2, alignItems: 'center', justifyContent: 'center' },
});
