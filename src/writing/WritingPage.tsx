import { useCallback, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, useWindowDimensions, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { EntrySession, SessionSnapshot } from '@/journal/EntrySession';
import type { Mood } from '@/journal/mood';
import { useLockStatus } from '@/lock/LockProvider';
import { Enso } from '@/motion/Enso';
import { Fade } from '@/motion/Fade';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, space, TOUCH_TARGET, uiType } from '@/theme/tokens';

import { Editor } from './Editor';
import { MoodPicker } from './MoodPicker';
import { PageHeader } from './PageHeader';
import { useFocusMode } from './useFocusMode';
import { useKeyboardOnOpen, useKeyboardVisible } from './useKeyboard';

interface WritingPageProps {
  session: EntrySession;
  entry: SessionSnapshot;
  /** What screen readers call this page. */
  label: string;
  /** The day it belongs to, as shown at the top. */
  day: string;
  placeholder: string;
  autoFocus: boolean;
  canFinish: boolean;
  doneHint: string;
  onDone: () => void;
  /** The page was finished: the closing circle is drawn on it, then both fade away. */
  closing?: 'drawing' | 'fading' | null;
  /** What sits at the foot of the page. It fades with the other controls. */
  foot: ReactNode;
}

/** A page to write on, for a new entry or an earlier one. */
export function WritingPage(props: WritingPageProps) {
  const { session, entry, label, day, placeholder, autoFocus, canFinish, doneHint, onDone, closing = null, foot } = props;
  const { name, colors, writing } = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  const input = useRef<TextInputInstance>(null);
  useKeyboardOnOpen(input);
  const locked = useLockStatus() === 'locked';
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
  const done = () => {
    reveal();
    closeMood();
    onDone();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: colors.paper }]}>
      <PageHeader
        entry={entry}
        day={day}
        canFinish={canFinish}
        doneHint={doneHint}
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
      <View style={styles.fill}>
        <Fade visible={!closing} hiddenOpacity={closing === 'drawing' ? 0.25 : 0} duration={motion.settle} style={styles.fill}>
          <View style={styles.fill} importantForAccessibility={choosingMood ? 'no-hide-descendants' : 'auto'}>
            <Editor
              // See Editor: it must start afresh when any of these change.
              key={[entry.page, name, writing.fontSize, fontScale].join()}
              session={session}
              inputRef={input}
              label={label}
              // A new page can start behind the lock; it is focused once that opens.
              autoFocus={autoFocus && !locked}
              placeholder={placeholder}
              onTyped={typed}
            />
          </View>
        </Fade>
        <MoodPicker visible={choosingMood} mood={entry.mood} onPick={pickMood} onClose={closeMood} />
        {closing && (
          <View style={[StyleSheet.absoluteFill, styles.circle]} importantForAccessibility="no-hide-descendants">
            <Fade visible={closing === 'drawing'} duration={motion.settle}>
              <Enso duration={motion.closingCircle} size={160} dot />
            </Fade>
          </View>
        )}
      </View>
      <Fade visible={controlsVisible && !choosingMood && !closing} style={[styles.foot, { marginBottom: keyboardVisible ? 0 : insets.bottom }]}>
        {foot}
      </Fade>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  circle: { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  notice: { paddingHorizontal: space.page, paddingVertical: space.s },
  foot: { minHeight: TOUCH_TARGET, flexDirection: 'row', justifyContent: 'center', gap: space.xl },
});
