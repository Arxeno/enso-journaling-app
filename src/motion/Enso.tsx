import { useEffect } from 'react';
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const EASE_OUT = Easing.bezier(...motion.easeOut);

/**
 * One turn of a brush, clockwise from the lower left. The second and third hairs
 * run beside it and lift off sooner or later, so the end looks dry, not cut.
 */
const HAIRS = [
  { radius: 38, sweep: 322, width: 5.5, opacity: 1 },
  { radius: 41.2, sweep: 300, width: 2.2, opacity: 0.75 },
  { radius: 35.2, sweep: 334, width: 1.4, opacity: 0.6 },
].map(({ radius, sweep, width, opacity }) => ({ width, opacity, d: arc(radius, sweep), length: (radius * sweep * Math.PI) / 180 }));

interface EnsoProps {
  /** Milliseconds for the stroke. With reduced motion it is simply there. */
  duration: number;
  size: number;
  /** What the circle is drawn around, when an entry closes. */
  dot?: boolean;
}

/** The ensō: a single brushstroke that draws itself once, when it appears. */
export function Enso({ duration, size, dot = false }: EnsoProps) {
  const { colors, reduceMotion } = useTheme();
  const drawn = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    // useTheme's reduceMotion already is the OS setting.
    drawn.set(reduceMotion ? 1 : withTiming(1, { duration, easing: EASE_OUT, reduceMotion: ReduceMotion.Never }));
  }, [drawn, duration, reduceMotion]);

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none" stroke={colors.moss} strokeLinecap="round">
      {HAIRS.map((hair) => (
        <Hair key={hair.d} {...hair} drawn={drawn} />
      ))}
      {dot && <Circle cx={50} cy={50} r={1.8} fill={colors.moss} stroke="none" />}
    </Svg>
  );
}

interface HairProps {
  d: string;
  length: number;
  width: number;
  opacity: number;
  drawn: SharedValue<number>;
}

function Hair({ d, length, width, opacity, drawn }: HairProps) {
  // A little longer than the path, or its round cap would show as a dot before the start.
  const whole = length + width;
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: whole * (1 - drawn.get()) }));
  return <AnimatedPath d={d} strokeWidth={width} opacity={opacity} strokeDasharray={[whole, whole]} animatedProps={animatedProps} />;
}

function arc(radius: number, sweep: number): string {
  const START = 130; // degrees clockwise from three o'clock
  const point = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return `${(50 + radius * Math.cos(angle)).toFixed(2)} ${(50 + radius * Math.sin(angle)).toFixed(2)}`;
  };
  return `M${point(START)}A${radius} ${radius} 0 1 1 ${point(START + sweep)}`;
}
