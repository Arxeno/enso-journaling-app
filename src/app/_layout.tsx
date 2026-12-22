import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseContext } from '@/db/DatabaseContext';
import { DatabaseGate } from '@/db/DatabaseGate';
import type { EnsoDb } from '@/db/types';
import { setReminder } from '@/device/enso';
import { clearExports } from '@/export/deliver';
import { purgeFallenLeaves } from '@/journal/entriesRepo';
import { LockGate } from '@/lock/LockGate';
import { LockProvider } from '@/lock/LockProvider';
import { useScreenGuard } from '@/lock/useScreenGuard';
import { Onboarding } from '@/onboarding/Onboarding';
import { SettingsProvider, useSettings } from '@/settings/SettingsProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

function ThemedApp() {
  const theme = useTheme();
  const { onboarded, reminderEnabled, reminderMinutes } = useSettings().settings;
  useScreenGuard();
  // Android keeps the alarm itself; this makes sure it matches the settings.
  useEffect(() => setReminder(reminderEnabled ? reminderMinutes : null), [reminderEnabled, reminderMinutes]);
  return (
    <>
      <StatusBar style={theme.statusBar} />
      <LockGate>
        {onboarded ? (
          <Stack
            screenOptions={{
              headerShown: false,
              // Screens settle in like ink: a fade, never a slide or bounce.
              animation: theme.reduceMotion ? 'none' : 'fade',
              animationDuration: motion.settle,
              contentStyle: { backgroundColor: theme.colors.paper },
            }}
          />
        ) : (
          <Onboarding />
        )}
      </LockGate>
    </>
  );
}

/**
 * B5: leaves older than 30 days go for good when the app starts or comes back.
 * Exported files are plain text, so copies from last time are cleared at the start
 * (not on return: another app may still be reading the one just shared).
 */
function Housekeeping({ db }: { db: EnsoDb }) {
  useEffect(() => {
    const tidy = () => {
      try {
        purgeFallenLeaves(db, Date.now());
      } catch {
        // Nothing depends on it; it runs again next time.
      }
    };
    tidy();
    clearExports();
    const change = AppState.addEventListener('change', (state) => {
      if (state === 'active') tidy();
    });
    return () => change.remove();
  }, [db]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DatabaseGate>
        {(db) => (
          <DatabaseContext value={db}>
            <Housekeeping db={db} />
            <SettingsProvider db={db}>
              <ThemeProvider>
                <LockProvider>
                  <ThemedApp />
                </LockProvider>
              </ThemeProvider>
            </SettingsProvider>
          </DatabaseContext>
        )}
      </DatabaseGate>
    </SafeAreaProvider>
  );
}
