import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';

import { LockState, type LockStatus } from './LockState';

const LockContext = createContext<LockState | null>(null);

export function LockProvider({ children }: { children: ReactNode }) {
  const { lockEnabled: enabled, lockAfterSeconds: afterSeconds } = useSettings().settings;
  // Settings are read before the first frame, so a locked journal is never drawn.
  const [lock] = useState(() => new LockState({ enabled, afterSeconds }, Date.now));
  useEffect(() => lock.configure({ enabled, afterSeconds }), [lock, enabled, afterSeconds]);

  useEffect(() => {
    const change = AppState.addEventListener('change', (state) => {
      if (state === 'active') lock.returned();
      else lock.left();
    });
    return () => change.remove();
  }, [lock]);

  return <LockContext.Provider value={lock}>{children}</LockContext.Provider>;
}

export function useLock(): LockState {
  const lock = useContext(LockContext);
  if (!lock) throw new Error('useLock must be used inside LockProvider');
  return lock;
}

export function useLockStatus(): LockStatus {
  const lock = useLock();
  return useSyncExternalStore(lock.subscribe, lock.get);
}
