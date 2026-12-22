/** E4: what the export asks of the AI that reads it. */
export type PromptChoice = 'reflect' | 'patterns' | 'coach' | 'none' | 'custom';

export const PROMPT_CHOICES: readonly { value: PromptChoice; label: string; about: string }[] = [
  { value: 'reflect', label: 'reflect', about: 'themes, shifts in mood or energy, and three questions to sit with.' },
  { value: 'patterns', label: 'patterns', about: 'what tends to come before good and bad days.' },
  { value: 'coach', label: 'gentle coach', about: 'one small, concrete suggestion for the coming week.' },
  { value: 'custom', label: 'your own', about: 'your own words to the ai.' },
  { value: 'none', label: 'none', about: 'entries only.' },
];

const TEMPLATES = {
  // Word for word from the PRD's sample export.
  reflect: `Name the themes that recur, any shift in my mood or energy, and anything I
seem to circle without saying directly. Quote my own words when you point
something out. End with three gentle questions for me to sit with.`,
  patterns: `Look for what tends to come before my better days and before my harder ones:
sleep, work, people, places, habits. Quote my own words as evidence, and say
so plainly when there is too little here to be sure. End with the two or
three patterns most worth watching.`,
  coach: `Read them as a kind and honest coach would. Tell me briefly what seems to be
going well and what seems heavy, in my own words where you can. Then suggest
one small, concrete thing to try in the coming week. Just one, easy to begin.`,
} as const;

/** The instructions for a choice, or null when the export should carry entries only. */
export function promptText(choice: PromptChoice, custom: string): string | null {
  if (choice === 'none') return null;
  if (choice === 'custom') return custom.trim() === '' ? null : custom.trim();
  return TEMPLATES[choice];
}
