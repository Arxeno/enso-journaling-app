import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';
import { motion, motionDuration } from '@/theme/tokens';

const EASE_OUT = Easing.bezier(...motion.easeOut);

interface FadeProps {
  visible: boolean;
  /** How much still shows while hidden. */
  hiddenOpacity?: number;
  /** Milliseconds; shortened when the OS asks for reduced motion. */
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Fades its children in and out. While hidden they keep their place but can't be
 * touched, and screen readers skip them.
 */
export function Fade({ visible, hiddenOpacity = 0, duration = motion.fade, style, children }: FadeProps) {
  const { reduceMotion } = useTheme();
  const opacity = useSharedValue(visible ? 1 : hiddenOpacity);

  useEffect(() => {
    opacity.set(
      withTiming(visible ? 1 : hiddenOpacity, {
        duration: motionDuration(duration, reduceMotion),
        easing: EASE_OUT,
        // motionDuration already honours the setting, keeping a brief cross-fade.
        reduceMotion: ReduceMotion.Never,
      }),
    );
  }, [visible, hiddenOpacity, duration, reduceMotion, opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      style={[style, animated, { pointerEvents: visible ? 'auto' : 'none' }]}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </Animated.View>
  );
}
