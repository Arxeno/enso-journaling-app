import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { motion } from '@/theme/tokens';

/**
 * W5, "chrome that leaves": three seconds into typing the controls fade away,
 * and stay away until revealed. They never leave while a screen reader is on,
 * because its user would have no way to know where they went.
 */
export function useFocusMode() {
  const [away, setAway] = useState(false);
  const screenReader = useScreenReader();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const typed = useCallback(() => {
    timer.current ??= setTimeout(() => {
      timer.current = undefined;
      setAway(true);
    }, motion.chromeIdle);
  }, []);

  const reveal = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setAway(false);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { controlsVisible: !away || screenReader, typed, reveal };
}

function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((value) => {
        if (mounted) setOn(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return on;
}
