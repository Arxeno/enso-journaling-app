import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, Keyboard } from 'react-native';

import { woodTap } from '@/device/enso';
import { useDb } from '@/db/DatabaseContext';
import { EntrySession } from '@/journal/EntrySession';
import { CONTINUE_WITHIN_MS, dayLabel, systemClock } from '@/journal/time';
import { useSettings } from '@/settings/SettingsProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, motionDuration } from '@/theme/tokens';
import { GlyphButton } from '@/ui/GlyphButton';
import { softTap } from '@/ui/haptics';
import { newEntryId, useSessionLifecycle } from '@/writing/useSessionLifecycle';
import { WritingPage } from '@/writing/WritingPage';

/** Home: today's page, ready to write on. */
export function TodayScreen() {
  const { reduceMotion } = useTheme();
  const { haptics, sound } = useSettings().settings;
  const router = useRouter();
  const session = useTodaySession();
  const entry = useSyncExternalStore(session.subscribe, session.getSnapshot);
  useHomeAfterAWhile();

  const [closing, setClosing] = useState<'drawing' | 'fading' | null>(null);
  const pageTurn = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pageTurn.current), []);
  const done = () => {
    // The entry is on disk and finished before anything moves on screen.
    if (!session.done()) return;
    Keyboard.dismiss();
    setClosing('drawing');
    if (haptics) softTap();
    if (sound) woodTap();
    AccessibilityInfo.announceForAccessibility('entry kept');
    const turn = () => {
      session.turnPage();
      setClosing(null);
    };
    const fade = () => {
      setClosing('fading');
      pageTurn.current = setTimeout(turn, motionDuration(motion.settle, reduceMotion));
    };
    // With reduced motion the circle is simply there, for a little less long.
    pageTurn.current = setTimeout(fade, reduceMotion ? motion.slow : motion.closingCircle);
  };

  const go = (screen: '/journal' | '/export' | '/settings') => {
    Keyboard.dismiss();
    router.push(screen);
  };

  return (
    <WritingPage
      session={session}
      entry={entry}
      label="today's page"
      day={dayLabel(entry.day, entry.day)}
      placeholder={entry.afterDone ? 'kept. begin again when ready.' : 'begin when ready.'}
      autoFocus={!entry.afterDone}
      canFinish={entry.hasContent}
      doneHint="finishes this entry. the next one starts on a new page."
      onDone={done}
      closing={closing}
      foot={
        <>
          <GlyphButton name="journal" label="journal" onPress={() => go('/journal')} />
          <GlyphButton name="export" label="export" onPress={() => go('/export')} />
          <GlyphButton name="settings" label="settings" onPress={() => go('/settings')} />
        </>
      }
    />
  );
}

function useTodaySession(): EntrySession {
  const db = useDb();
  const { dayStartHour } = useSettings().settings;
  const [session] = useState(() => new EntrySession({ db, clock: systemClock, newId: newEntryId, dayStartHour }));
  useEffect(() => session.setDayStartHour(dayStartHour), [session, dayStartHour]);
  useSessionLifecycle(session);
  // Other screens read and change the same entries: save on the way out, catch up on return.
  useFocusEffect(
    useCallback(() => {
      session.resume();
      return () => {
        session.flush();
      };
    }, [session]),
  );
  return session;
}

/**
 * W1: opening the app means opening today's page. After more than half an hour
 * away it comes back here, whichever screen was left open.
 */
function useHomeAfterAWhile(): void {
  const router = useRouter();
  const navigation = useNavigation();
  useEffect(() => {
    let leftAt: number | null = null;
    const change = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        leftAt ??= Date.now();
        return;
      }
      const away = leftAt === null ? 0 : Date.now() - leftAt;
      leftAt = null;
      if (away > CONTINUE_WITHIN_MS && !navigation.isFocused()) router.dismissTo('/');
    });
    return () => change.remove();
  }, [router, navigation]);
}
