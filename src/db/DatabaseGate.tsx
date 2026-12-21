import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, useColorScheme, View } from 'react-native';

import { space, themes, uiType } from '@/theme/tokens';

import { db } from './client';
import { runMigrations } from './migrate';
import type { EnsoDb } from './types';

type State = { status: 'migrating' } | { status: 'ready' } | { status: 'failed'; message: string };

/**
 * Opens the journal and applies pending migrations before anything else renders.
 * If that fails the app says so plainly and touches nothing: no data is ever
 * deleted or reset to "fix" a failed open.
 */
export function DatabaseGate({ children }: { children: (db: EnsoDb) => ReactNode }) {
  const [state, setState] = useState<State>({ status: 'migrating' });
  const scheme = useColorScheme();
  const colors = (scheme === 'dark' ? themes.sumi : themes.washi).colors;

  useEffect(() => {
    let cancelled = false;
    runMigrations(db)
      .then(() => !cancelled && setState({ status: 'ready' }))
      .catch((e: unknown) => !cancelled && setState({ status: 'failed', message: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'ready') return <>{children(db)}</>;

  return (
    <View style={[styles.fill, { backgroundColor: colors.paper }]}>
      {state.status === 'failed' && (
        <View style={styles.message}>
          <Text style={[uiType.body, { color: colors.ink }]}>ensō could not open your journal.</Text>
          <Text style={[uiType.label, { color: colors.stone, marginTop: space.s }]}>
            nothing was changed. close the app and try again.
          </Text>
          <Text selectable style={[uiType.label, { color: colors.stone, marginTop: space.l }]}>
            {state.message}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: space.page },
});
