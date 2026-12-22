import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { dayLabel, dayParts } from '@/journal/time';
import { useTheme } from '@/theme/ThemeProvider';
import { TOUCH_TARGET, uiType } from '@/theme/tokens';
import { GlyphButton } from '@/ui/GlyphButton';

import { monthOf, monthWeeks, shiftMonth, type PickedRange } from '@/journal/calendar';

interface RangeCalendarProps {
  today: string;
  picked: PickedRange | null;
  onPick: (day: string) => void;
}

const WEEKDAYS = ['m', 't', 'w', 't', 'f', 's', 's'];

/** Two taps: the first day, then the last. */
export function RangeCalendar({ today, picked, onPick }: RangeCalendarProps) {
  const { colors } = useTheme();
  const [month, setMonth] = useState(() => monthOf(picked?.to ?? today));
  const { month: name, year } = dayParts(`${month}-01`);

  return (
    <View>
      <View style={styles.header}>
        <GlyphButton name="back" label="month before" onPress={() => setMonth(shiftMonth(month, -1))} />
        <Text accessibilityLiveRegion="polite" style={[uiType.body, { color: colors.ink }]}>
          {`${name.toLowerCase()} ${year}`}
        </Text>
        {month < monthOf(today) ? (
          <GlyphButton name="next" label="month after" onPress={() => setMonth(shiftMonth(month, 1))} />
        ) : (
          <View style={styles.noNext} />
        )}
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((letter, i) => (
          <Text key={i} style={[uiType.label, styles.weekday, { color: colors.stone }]}>
            {letter}
          </Text>
        ))}
      </View>
      {monthWeeks(month).map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((day, j) => (day === null ? <View key={j} style={styles.cell} /> : <Day key={j} day={day} today={today} picked={picked} onPick={onPick} />))}
        </View>
      ))}
    </View>
  );
}

function Day({ day, today, picked, onPick }: RangeCalendarProps & { day: string }) {
  const { colors } = useTheme();
  const ahead = day > today;
  const within = picked !== null && day >= picked.from && day <= picked.to;
  const end = within && (day === picked.from || day === picked.to);
  const color = ahead ? colors.hairline : end ? colors.paper : colors.ink;
  return (
    <Pressable
      disabled={ahead}
      onPress={() => onPick(day)}
      accessibilityRole="button"
      accessibilityLabel={dayLabel(day, today)}
      accessibilityState={{ selected: within, disabled: ahead }}
      style={styles.cell}
    >
      <View style={[styles.mark, within && { backgroundColor: end ? colors.moss : colors.hairline }]}>
        <Text style={[end ? uiType.strong : uiType.body, { color }]}>{dayParts(day).date}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noNext: { width: TOUCH_TARGET },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  mark: { minWidth: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
