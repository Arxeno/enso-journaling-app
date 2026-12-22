import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, TextInput, type TextInputInstance } from 'react-native';

import { dryInk, spaceLines } from '@/device/enso';
import type { EntrySession } from '@/journal/EntrySession';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, space } from '@/theme/tokens';

interface EditorProps {
  session: EntrySession;
  inputRef: RefObject<TextInputInstance | null>;
  /** What screen readers call this page. */
  label: string;
  placeholder: string;
  autoFocus: boolean;
  onTyped: () => void;
}

/**
 * A plain text input (W4: Markdown is typed, and rendered only when reading).
 *
 * The input is uncontrolled so typing never waits for JavaScript, even in a very
 * long entry. That has two catches on Android:
 *
 * - If its text style changes while it is mounted, React Native resets it to the text
 *   it started with. So the parent MUST give it a new `key` whenever the page, theme or
 *   text size changes; it then starts again from the session's current text.
 * - Only text it started with gets a line height. A page that starts empty is given one
 *   with its first letter, when the input is sure to be on screen.
 */
export function Editor({ session, inputRef, label, placeholder, autoFocus, onTyped }: EditorProps) {
  const { colors, writing, reduceMotion } = useTheme();
  const [initialText] = useState(() => session.getBody());
  const end = useRef(initialText.length);
  const unspaced = useRef(initialText === '');

  useEffect(() => {
    // Carry on at the end of an entry that is already under way.
    if (end.current > 0) inputRef.current?.setSelection(end.current, end.current);
  }, [inputRef]);

  useEffect(() => {
    if (inputRef.current) dryInk(inputRef.current, colors.inkFresh, colors.ink, reduceMotion ? 0 : motion.inkDry);
  }, [inputRef, colors, reduceMotion]);

  return (
    <TextInput
      ref={inputRef}
      multiline
      autoFocus={autoFocus}
      defaultValue={initialText}
      onChangeText={(text) => {
        session.setBody(text);
        if (unspaced.current && inputRef.current) {
          unspaced.current = false;
          spaceLines(inputRef.current, writing.lineHeight);
        }
        onTyped();
      }}
      placeholder={placeholder}
      placeholderTextColor={colors.stone}
      cursorColor={colors.moss}
      selectionHandleColor={colors.moss}
      selectionColor={`${colors.moss}40`}
      autoCapitalize="sentences"
      // Keep autofill services away from the page.
      autoComplete="off"
      importantForAutofill="no"
      disableFullscreenUI
      underlineColorAndroid="transparent"
      accessibilityLabel={label}
      style={[styles.input, writing, { color: colors.ink }]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    textAlignVertical: 'top',
    paddingHorizontal: space.page,
    paddingTop: space.m,
    paddingBottom: space.l,
  },
});
