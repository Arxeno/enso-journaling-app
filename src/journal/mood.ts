/** M1: mood as five weathers, stored as 5 (clear) to 1 (storm). */
export type Mood = 1 | 2 | 3 | 4 | 5;

export const MOODS: readonly { value: Mood; label: string }[] = [
  { value: 5, label: 'clear' },
  { value: 4, label: 'light cloud' },
  { value: 3, label: 'overcast' },
  { value: 2, label: 'rain' },
  { value: 1, label: 'storm' },
];

export function moodLabel(mood: Mood): string {
  return MOODS.find((m) => m.value === mood)!.label;
}

/** Reads a stored value; anything outside 1–5 counts as unset. */
export function toMood(value: number | null): Mood | null {
  return MOODS.find((m) => m.value === value)?.value ?? null;
}
