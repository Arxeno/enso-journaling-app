import { useNavigation } from 'expo-router';
import { useEffect, useState, type RefObject } from 'react';
import { AppState, Keyboard, type TextInputInstance } from 'react-native';

import { useLock } from '@/lock/LockProvider';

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
 * focus, so this waits for that rather than for the app becoming active. Behind the
 * lock it waits for that to open too, or words would go to a page nobody can see.
 */
export function useKeyboardOnOpen(input: RefObject<TextInputInstance | null>): void {
  const navigation = useNavigation();
  const lock = useLock();
  useEffect(() => {
    let opening = true;
    const focusPage = () => {
      if (!navigation.isFocused()) return; // another screen is covering this page
      // focus() does nothing on an input that already has it, so let go first.
      input.current?.blur();
      input.current?.focus();
    };
    const change = AppState.addEventListener('change', (state) => {
      if (state !== 'active') opening = true;
    });
    const focus = AppState.addEventListener('focus', () => {
      if (!opening || lock.get() === 'locked') return;
      opening = false;
      focusPage();
    });
    let wasLocked = lock.get() === 'locked';
    const stopWatchingLock = lock.subscribe(() => {
      const locked = lock.get() === 'locked';
      if (wasLocked && !locked) {
        // After a PIN the window already has focus. After the fingerprint prompt it is
        // still on its way, and the focus event above tries again.
        opening = true;
        focusPage();
      }
      wasLocked = locked;
    });
    // On a cold start autoFocus has usually done the job already.
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      opening = false;
    });
    return () => {
      change.remove();
      focus.remove();
      stopWatchingLock();
      shown.remove();
    };
  }, [input, navigation, lock]);
}
