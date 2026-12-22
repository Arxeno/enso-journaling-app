import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseContext } from '@/db/DatabaseContext';
import { DatabaseGate } from '@/db/DatabaseGate';
import { SettingsProvider } from '@/settings/SettingsProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

function ThemedStack() {
  const theme = useTheme();
  return (
    <>
      <StatusBar style={theme.statusBar} />
      <Stack
        screenOptions={{
          headerShown: false,
          // Screens settle in like ink: a fade, never a slide or bounce.
          animation: theme.reduceMotion ? 'none' : 'fade',
          animationDuration: motion.settle,
          contentStyle: { backgroundColor: theme.colors.paper },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <DatabaseGate>
        {(db) => (
          <DatabaseContext value={db}>
            <SettingsProvider db={db}>
              <ThemeProvider>
                <ThemedStack />
              </ThemeProvider>
            </SettingsProvider>
          </DatabaseContext>
        )}
      </DatabaseGate>
    </SafeAreaProvider>
  );
}
