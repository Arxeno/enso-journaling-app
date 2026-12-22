import type { ThemePreference } from '@/theme/tokens';
import { Chips } from '@/ui/Chips';

import { useSettings } from './SettingsProvider';

const THEMES: readonly { value: ThemePreference; label: string }[] = [
  { value: 'washi', label: 'washi' },
  { value: 'sumi', label: 'sumi' },
  { value: 'system', label: 'follow the phone' },
];

export function ThemeChips() {
  const { settings, update } = useSettings();
  return <Chips label="theme" choices={THEMES} chosen={settings.theme} onChoose={(value) => update('theme', value)} />;
}
