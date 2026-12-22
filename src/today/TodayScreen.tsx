import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Mood } from '@/journal/mood';
import { Fade } from '@/motion/Fade';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, motionDuration, space, uiType } from '@/theme/tokens';

import { Editor } from './Editor';
import { MoodPicker } from './MoodPicker';
import { TodayHeader } from './TodayHeader';
import { useEntrySession } from './useEntrySession';
import { useFocusMode } from './useFocusMode';
import { useKeyboardOnOpen, useKeyboardVisible } from './useKeyboard';

/** Home: today's page, ready to write on. */
export function TodayScreen() {
  const { name, colors, writing, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  const session = useEntrySession();
  const entry = useSyncExternalStore(session.subscribe, session.getSnapshot);

  const input = useRef<TextInputInstance>(null);
  useKeyboardOnOpen(input);
  const { controlsVisible, typed, reveal } = useFocusMode();
  const keyboardVisible = useKeyboardVisible(reveal);

  const [choosingMood, setChoosingMood] = useState(false);
  const closeMood = useCallback(() => setChoosingMood(false), []);
  const toggleMood = () => {
    reveal();
    setChoosingMood((open) => !open);
  };
  const pickMood = (mood: Mood | null) => {
    session.setMood(mood);
    closeMood();
  };

  const [closing, setClosing] = useState(false);
  const pageTurn = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pageTurn.current), []);
  const done = () => {
    // The entry is on disk and finished before anything moves on screen.
    if (!session.done()) return;
    closeMood();
    Keyboard.dismiss();
    setClosing(true);
    AccessibilityInfo.announceForAccessibility('entry kept');
    pageTurn.current = setTimeout(
      () => {
        session.turnPage();
        reveal();
        setClosing(false);
      },
      motionDuration(motion.settle, reduceMotion),
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: colors.paper }]}>
      <TodayHeader
        entry={entry}
        visible={(controlsVisible || choosingMood) && !closing}
        onReveal={reveal}
        onMood={toggleMood}
        onDone={done}
      />
      {entry.saveFailed && (
        <Text accessibilityLiveRegion="polite" style={[uiType.label, styles.notice, { color: colors.ink }]}>
          not saved yet. your words are still here, and ensō keeps trying.
        </Text>
      )}
      <View style={[styles.fill, { paddingBottom: keyboardVisible ? 0 : insets.bottom }]}>
        <Fade visible={!closing} duration={motion.settle} style={styles.fill}>
          <View style={styles.fill} importantForAccessibility={choosingMood ? 'no-hide-descendants' : 'auto'}>
            <Editor
              // See Editor: it must start afresh when any of these change.
              key={[entry.page, name, writing.fontSize, fontScale].join()}
              session={session}
              inputRef={input}
              autoFocus={!entry.afterDone}
              placeholder={entry.afterDone ? 'kept. begin again when ready.' : 'begin when ready.'}
              onTyped={typed}
            />
          </View>
        </Fade>
        <MoodPicker visible={choosingMood} mood={entry.mood} onPick={pickMood} onClose={closeMood} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  notice: { paddingHorizontal: space.page, paddingVertical: space.s },
});
