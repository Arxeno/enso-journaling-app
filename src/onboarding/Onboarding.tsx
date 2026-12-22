import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoosePin } from '@/lock/ChoosePin';
import { Enso } from '@/motion/Enso';
import { Fade } from '@/motion/Fade';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { GLYPH_STROKE, motion, space, uiType } from '@/theme/tokens';
import { TextButton } from '@/ui/TextButton';
import { ToggleRow } from '@/ui/ToggleRow';
import { ThemeChips } from '@/settings/ThemeChips';

type Step = 'intro' | 'cards' | 'pin' | 'look';

/** The first launch, about twenty seconds. Everything in it can be skipped and changed later. */
export function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { settings, update } = useSettings();
  const [step, setStep] = useState<Step>('intro');
  const [card, setCard] = useState(0);
  const finish = () => update('onboarded', true);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'intro') return false; // leaves the app
      setStep(step === 'cards' ? 'intro' : 'cards');
      return true;
    });
    return () => back.remove();
  }, [step]);

  return (
    <View style={[styles.fill, { backgroundColor: colors.paper, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {step === 'intro' && <Intro onBegin={() => setStep('cards')} />}
      {step === 'cards' && (
        <Cards
          at={card}
          onMove={setCard}
          onSkip={finish}
          onDone={() => setStep('look')}
          lock={
            settings.lockEnabled ? (
              <Text style={[uiType.body, { color: colors.moss }]}>the lock is on.</Text>
            ) : (
              <ToggleRow label="lock ensō" on={false} onChange={() => setStep('pin')} />
            )
          }
        />
      )}
      {step === 'pin' && <ChoosePin onSet={() => setStep('cards')} />}
      {step === 'look' && (
        <View style={styles.fill}>
          <View style={styles.middle}>
            <Text style={[uiType.heading, { color: colors.ink }]}>washi is paper by day, sumi is ink by night.</Text>
            <ThemeChips />
          </View>
          <View style={styles.foot}>
            <TextButton label="start writing" strong onPress={finish} />
          </View>
        </View>
      )}
    </View>
  );
}

function Intro({ onBegin }: { onBegin: () => void }) {
  const { colors } = useTheme();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), motion.ensoIntro);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={styles.fill}>
      <View style={[styles.middle, styles.centred]}>
        <Enso duration={motion.ensoIntro} size={176} />
        <Fade visible={drawn} duration={motion.slow}>
          <Text style={[uiType.heading, { color: colors.ink }]}>a quiet place to write.</Text>
        </Fade>
      </View>
      <Fade visible={drawn} duration={motion.slow} style={styles.foot}>
        <TextButton label="begin" strong onPress={onBegin} />
      </Fade>
    </View>
  );
}

interface CardsProps {
  at: number;
  onMove: (card: number) => void;
  onSkip: () => void;
  onDone: () => void;
  lock: ReactNode;
}

function Cards({ at, onMove, onSkip, onDone, lock }: CardsProps) {
  const { colors, reduceMotion } = useTheme();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const cards = [
    { title: 'everything stays on this phone.', more: 'no account, no cloud. ensō can’t even reach the internet.' },
    { title: 'export any days for your ai.', more: 'one markdown file, given only to the app you choose.' },
    { title: 'lock it with your face or fingerprint.', more: lock },
  ];
  const last = at === cards.length - 1;

  return (
    <View style={styles.fill}>
      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: at * width, y: 0 }}
        onMomentumScrollEnd={(event) => onMove(Math.round(event.nativeEvent.contentOffset.x / width))}
        style={styles.fill}
      >
        {cards.map(({ title, more }, i) => (
          <View key={title} style={[styles.middle, { width }]} importantForAccessibility={i === at ? 'auto' : 'no-hide-descendants'}>
            <Text style={[uiType.heading, { color: colors.ink }]}>{title}</Text>
            {typeof more === 'string' ? <Text style={[uiType.body, { color: colors.stone }]}>{more}</Text> : more}
          </View>
        ))}
      </ScrollView>
      <View accessible accessibilityLabel={`${at + 1} of ${cards.length}`} style={styles.dots}>
        {cards.map(({ title }, i) => (
          <View key={title} style={[styles.dot, { borderColor: colors.stone }, i === at && { backgroundColor: colors.stone }]} />
        ))}
      </View>
      <View style={styles.foot}>
        <TextButton
          label="next"
          strong
          onPress={() => {
            if (last) {
              onDone();
              return;
            }
            scroll.current?.scrollTo({ x: (at + 1) * width, animated: !reduceMotion });
            onMove(at + 1);
          }}
        />
        <TextButton label="skip" onPress={onSkip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, justifyContent: 'center', gap: space.l, paddingHorizontal: space.page },
  centred: { alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space.s, paddingBottom: space.m },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: GLYPH_STROKE },
  foot: { alignItems: 'center', paddingBottom: space.l },
});
