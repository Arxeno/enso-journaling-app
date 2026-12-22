import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLoaded } from '@/browse/useLoaded';
import { useDb } from '@/db/DatabaseContext';
import { journalDay, systemClock } from '@/journal/time';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, motionDuration, space, uiType } from '@/theme/tokens';
import { Chips } from '@/ui/Chips';
import { Screen } from '@/ui/Screen';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';

import { pickDay, type PickedRange } from '@/journal/calendar';
import { copyExport, shareExport, writeExport } from './deliver';
import { countRange, journalRange, loadForExport } from './exportRepo';
import { buildExport } from './markdown';
import { PROMPT_CHOICES, promptText } from './prompts';
import {
  estimateTokens,
  exportFileName,
  MANY_TOKENS,
  presetRange,
  RANGE_CHOICES,
  rangeTitle,
  type DayRange,
  type RangeChoice,
} from './range';
import { RangeCalendar } from './RangeCalendar';
import { Seal } from './Seal';

type Delivery = 'share' | 'copy';

/** E1–E5: choose the days, see what they hold, and hand them over as Markdown. */
export function ExportScreen() {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { settings, update } = useSettings();
  const { dayStartHour } = settings;

  const [choice, setChoice] = useState<RangeChoice>('last-7');
  const [picked, setPicked] = useState<PickedRange | null>(null);
  const load = useCallback(() => {
    const today = journalDay(systemClock(), dayStartHour);
    let range: DayRange | null;
    if (choice === 'all') range = journalRange(db);
    else if (choice === 'custom') range = picked;
    else range = presetRange(choice, today);
    return { today, range, counts: range ? countRange(db, range) : { entries: 0, words: 0 } };
  }, [db, dayStartHour, choice, picked]);
  const [{ today, range, counts }] = useLoaded(load);

  const prompt = useCustomPrompt();
  const [asking, setAsking] = useState<Delivery | null>(null);
  const [status, setStatus] = useState('');
  const [stamped, setStamped] = useState(false);
  const busy = useRef(false);

  const change = (apply: () => void) => {
    setStatus('');
    apply();
  };

  const deliver = async (how: Delivery) => {
    if (!range || busy.current) return;
    busy.current = true;
    setAsking(null);
    setStatus('');
    try {
      const text = buildExport(loadForExport(db, range), {
        range,
        includeMood: settings.exportMood,
        includeTags: settings.exportTags,
        includeEmptyDays: settings.exportEmptyDays,
        prompt: promptText(settings.exportPrompt, prompt.text),
        appVersion: appVersion(),
        exportedAt: systemClock(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (how === 'copy') {
        if (!(await copyExport(text))) {
          setStatus('that’s too long to copy. export the file instead.');
          return;
        }
        setStatus('copied.');
      }
      const uri = how === 'share' ? await writeExport(exportFileName(range, choice === 'all'), text) : null;
      setStamped(true);
      await pause(motionDuration(motion.slow, reduceMotion));
      if (uri) await shareExport(uri);
    } catch {
      setStatus('that didn’t work, and nothing left the phone. try again.');
    } finally {
      setStamped(false);
      busy.current = false;
    }
  };
  const start = (how: Delivery) => (settings.exportNoticeSeen ? void deliver(how) : setAsking(how));

  const tokens = estimateTokens(counts.words);
  return (
    <Screen title="export">
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.fill} contentContainerStyle={styles.content}>
          <Chips label="which days" choices={RANGE_CHOICES} chosen={choice} onChoose={(value) => change(() => setChoice(value))} />
          {choice === 'custom' && (
            <RangeCalendar today={today} picked={picked} onPick={(day) => change(() => setPicked(pickDay(picked, day)))} />
          )}

          <View accessibilityLiveRegion="polite" style={styles.preview}>
            <Text style={[uiType.heading, { color: colors.ink }]}>{range ? rangeTitle(range).toLowerCase() : ''}</Text>
            <Text style={[uiType.body, { color: colors.stone }]}>{summary(choice, picked, counts, tokens)}</Text>
            {tokens > MANY_TOKENS && (
              <Text style={[uiType.label, { color: colors.stone }]}>that’s a lot for one conversation. a shorter range may be read more closely.</Text>
            )}
          </View>

          <View>
            <ToggleRow label="weather" on={settings.exportMood} onChange={(on) => change(() => update('exportMood', on))} />
            <ToggleRow label="tags" on={settings.exportTags} onChange={(on) => change(() => update('exportTags', on))} />
            <ToggleRow label="days without writing" on={settings.exportEmptyDays} onChange={(on) => change(() => update('exportEmptyDays', on))} />
          </View>

          <View style={styles.prompt}>
            <Text style={[uiType.label, { color: colors.stone }]}>what to ask of the ai</Text>
            <Chips
              label="what to ask of the ai"
              choices={PROMPT_CHOICES}
              chosen={settings.exportPrompt}
              onChoose={(value) => change(() => update('exportPrompt', value))}
            />
            {settings.exportPrompt === 'custom' ? (
              <TextInput
                multiline
                defaultValue={prompt.text}
                onChangeText={(text) => change(() => prompt.setText(text))}
                placeholder="what would you like it to look for?"
                placeholderTextColor={colors.stone}
                cursorColor={colors.moss}
                selectionColor={`${colors.moss}40`}
                autoComplete="off"
                importantForAutofill="no"
                accessibilityLabel="your own words to the ai"
                style={[uiType.body, styles.input, { color: colors.ink, borderColor: colors.hairline }]}
              />
            ) : (
              <Text style={[uiType.label, { color: colors.stone }]}>{PROMPT_CHOICES.find((p) => p.value === settings.exportPrompt)?.about}</Text>
            )}
          </View>
        </ScrollView>

        <View style={[styles.foot, { paddingBottom: insets.bottom + space.s }]}>
          {status !== '' && (
            <Text accessibilityLiveRegion="polite" style={[uiType.label, { color: colors.ink }]}>
              {status}
            </Text>
          )}
          {asking !== null ? (
            <>
              <Text accessibilityLiveRegion="polite" style={[uiType.body, { color: colors.ink }]}>
                this leaves ensō unencrypted. whatever app you give it to can read it.
              </Text>
              <View style={styles.actions}>
                <TextButton
                  label="go on"
                  strong
                  onPress={() => {
                    update('exportNoticeSeen', true);
                    void deliver(asking);
                  }}
                />
                <TextButton label="not now" onPress={() => setAsking(null)} />
              </View>
            </>
          ) : (
            counts.entries > 0 && (
              <View style={styles.actions}>
                <TextButton label="export .md" strong onPress={() => start('share')} />
                <TextButton label="copy the text" onPress={() => start('copy')} />
              </View>
            )
          )}
        </View>
      </KeyboardAvoidingView>
      <Seal stamped={stamped} />
    </Screen>
  );
}

function summary(choice: RangeChoice, picked: PickedRange | null, counts: { entries: number; words: number }, tokens: number): string {
  if (choice === 'custom' && !picked) return 'tap the first day, then the last.';
  const parts =
    counts.entries === 0
      ? ['nothing written here.']
      : [`${amount(counts.entries)} ${counts.entries === 1 ? 'entry' : 'entries'}`, `${amount(counts.words)} ${counts.words === 1 ? 'word' : 'words'}`, `≈${amount(tokens)} tokens`];
  if (choice === 'custom' && picked && !picked.complete) parts.push('now the last day');
  return parts.join(' · ');
}

/** 12345 → "12,345" */
const amount = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** "1.0" from "1.0.3": the PRD's header names only the first two parts. */
const appVersion = () => (Constants.expoConfig?.version ?? '1.0').split('.').slice(0, 2).join('.');

/** The owner's own prompt, kept for next time shortly after they stop typing or leave. */
function useCustomPrompt() {
  const { settings, update } = useSettings();
  const [text, setText] = useState(settings.exportCustomPrompt);
  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (unsaved.current !== null) update('exportCustomPrompt', unsaved.current);
    unsaved.current = null;
  }, [update]);
  useEffect(() => save, [save]);

  return {
    text,
    setText: (next: string) => {
      setText(next);
      unsaved.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(save, 500);
    },
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.page, paddingTop: space.m, paddingBottom: space.l, gap: space.l },
  preview: { gap: space.xs },
  prompt: { gap: space.s },
  input: { minHeight: 96, textAlignVertical: 'top', borderWidth: 1.25, borderRadius: space.m, padding: space.m },
  foot: { paddingHorizontal: space.page, paddingTop: space.s },
  actions: { flexDirection: 'row', gap: space.xl },
});
