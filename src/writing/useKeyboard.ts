import { useNavigation } from 'expo-router';
import { useEffect, useState, type RefObject } from 'react';
import { AppState, Keyboard, type TextInputInstance } from 'react-native';

export function useKeyboardVisible(onHide: () => void): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setVisible(false);
      onHide();
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [onHide]);
  return visible;
}

/**
 * W1: the keyboard is up whenever the app is opened on a page, including on return
 * from the background. Android ignores a request for the keyboard until the window has
 * focus, so this waits for that rather than for the app becoming active.
 */
export function useKeyboardOnOpen(input: RefObject<TextInputInstance | null>): void {
  const navigation = useNavigation();
  useEffect(() => {
    let opening = true;
    const change = AppState.addEventListener('change', (state) => {
      if (state !== 'active') opening = true;
    });
    const focus = AppState.addEventListener('focus', () => {
      if (!opening) return;
      opening = false;
      if (!navigation.isFocused()) return; // another screen is covering this page
      // focus() does nothing on an input that already has it, so let go first.
      input.current?.blur();
      input.current?.focus();
    });
    // On a cold start autoFocus has usually done the job already.
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      opening = false;
    });
    return () => {
      change.remove();
      focus.remove();
      shown.remove();
    };
  }, [input, navigation]);
}
