import Constants from 'expo-constants';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { useEffect } from 'react';

import { useSettings } from '@/settings/SettingsProvider';

/** "Ensō dev", never the real app (app.config.ts). */
export const isDevBuild = Constants.expoConfig?.extra?.devBuild === true;

/**
 * S2: FLAG_SECURE hides the pages in recent apps and blocks screenshots. The real
 * app has it from its very first frame (plugins/withEnsoAndroid.js) and never takes
 * it off; a dev build can, to take pictures of the interface.
 */
export function useScreenGuard(): void {
  const { devScreenshots } = useSettings().settings;
  const allowed = isDevBuild && devScreenshots;
  useEffect(() => {
    const apply = allowed ? allowScreenCaptureAsync : preventScreenCaptureAsync;
    apply('enso').catch(() => {});
  }, [allowed]);
}
