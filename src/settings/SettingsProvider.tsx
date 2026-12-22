import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { EnsoDb } from '@/db/types';

import type { SettingKey, Settings } from './definitions';
import { loadSettings, saveSetting } from './repo';

interface SettingsContextValue {
  settings: Settings;
  /** Writes to the database first, then updates the UI. */
  update: <K extends SettingKey>(key: K, value: Settings[K]) => void;
  /** Reads them all again, after something else changed the database. */
  reload: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ db, children }: { db: EnsoDb; children: ReactNode }) {
  // Read synchronously so the first frame already has the right theme.
  const [settings, setSettings] = useState<Settings>(() => loadSettings(db));

  const update = useCallback(
    <K extends SettingKey>(key: K, value: Settings[K]) => {
      saveSetting(db, key, value);
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [db],
  );

  const reload = useCallback(() => setSettings(loadSettings(db)), [db]);

  const value = useMemo(() => ({ settings, update, reload }), [settings, update, reload]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
