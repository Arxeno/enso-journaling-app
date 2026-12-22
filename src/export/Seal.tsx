import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Fade } from '@/motion/Fade';
import { useTheme } from '@/theme/ThemeProvider';

/** The small hanko stamped when an export is made: the only vermilion in the app. */
export function Seal({ stamped }: { stamped: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Fade visible={stamped}>
        <Svg width={88} height={88} viewBox="0 0 88 88" style={styles.tilt}>
          <Rect x={6} y={6} width={76} height={76} rx={9} fill={colors.seal} />
          {/* An open ensō, cut out of the ink. */}
          <Path
            d="M57 27.5A21.5 21.5 0 1 0 65.2 41"
            fill="none"
            stroke={colors.paper}
            strokeWidth={5}
            strokeLinecap="round"
          />
        </Svg>
      </Fade>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  // Pressed by hand, so not quite straight.
  tilt: { transform: [{ rotate: '-4deg' }] },
});
