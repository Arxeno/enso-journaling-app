/**
 * E2: writes the export exactly as the PRD's "Markdown export for AI" section
 * defines it. The sample there is the golden test.
 */
import { moodLabel, MOODS, type Mood } from '@/journal/mood';
import { addDays, dayParts, timeOfDay, toIsoWithOffset, type Moment } from '@/journal/time';
import { scanBlocks, splitLines } from '@/markdown/blocks';

import { rangeTitle, spanPhrase, type DayRange } from './range';

export interface ExportEntry {
  day: string;
  createdAt: string;
  mood: Mood | null;
  tags: string[];
  body: string;
  wordCount: number;
}

export interface ExportOptions {
  range: DayRange;
  includeMood: boolean;
  includeTags: boolean;
  /** List days without writing as "no entry" instead of leaving them out. */
  includeEmptyDays: boolean;
  /** Instructions for the AI, or null for entries only. */
  prompt: string | null;
  appVersion: string;
  exportedAt: Moment;
  /** IANA name, e.g. Asia/Jakarta. */
  timezone: string;
}

/** `entries` must be in the order they were written, days oldest first. */
export function buildExport(entries: readonly ExportEntry[], options: ExportOptions): string {
  const { range, prompt } = options;
  const blocks = [frontMatter(entries, options), `# Journal · ${rangeTitle(range)}`];
  if (prompt !== null) blocks.push(promptQuote(prompt, range));

  const days = new Map<string, ExportEntry[]>();
  if (options.includeEmptyDays) {
    for (let day = range.from; day <= range.to; day = addDays(day, 1)) days.set(day, []);
  }
  for (const entry of entries) {
    const sameDay = days.get(entry.day);
    if (sameDay) sameDay.push(entry);
    else days.set(entry.day, [entry]);
  }

  for (const [day, written] of days) {
    const { weekday, date, month, year } = dayParts(day);
    blocks.push(`## ${weekday}, ${date} ${month} ${year}`);
    if (written.length === 0) blocks.push('no entry');
    for (const entry of written) {
      blocks.push(entryHeading(entry, options));
      const body = trimBlankLines(shiftHeadings(entry.body));
      if (body !== '') blocks.push(body);
    }
  }
  return `${blocks.join('\n\n')}\n`;
}

function frontMatter(entries: readonly ExportEntry[], options: ExportOptions): string {
  const { from, to } = options.range;
  const lines = [
    '---',
    `app: Ensō ${options.appVersion}`,
    `exported_at: ${toIsoWithOffset(options.exportedAt)}`,
    `range: ${from} to ${to}`,
    `timezone: ${options.timezone}`,
    `entries: ${entries.length}`,
    `words: ${entries.reduce((sum, entry) => sum + entry.wordCount, 0)}`,
  ];
  if (options.includeMood) lines.push(`mood_scale: ${MOODS.map(({ value, label }) => `${value} ${label}`).join(', ')}`);
  lines.push('---');
  return lines.join('\n');
}

function promptQuote(prompt: string, range: DayRange): string {
  const opening = `**To the AI reading this:** these are my private journal entries for ${spanPhrase(range)}.`;
  return [opening, ...splitLines(prompt)].map((line) => (line.trim() === '' ? '>' : `> ${line}`)).join('\n');
}

function entryHeading(entry: ExportEntry, { includeMood, includeTags }: ExportOptions): string {
  const parts = [`### ${timeOfDay(entry.createdAt)}`];
  if (includeMood && entry.mood !== null) parts.push(`mood: ${moodLabel(entry.mood)} (${entry.mood}/5)`);
  if (includeTags && entry.tags.length > 0) parts.push(entry.tags.map((tag) => `#${tag}`).join(' '));
  return parts.join(' · ');
}

function trimBlankLines(text: string): string {
  return text.replace(/^(?:[ \t]*\n)+/, '').replace(/\s+$/, '');
}

/** The first level below the export's own title, day and entry headings. */
const TOP_LEVEL = 4;

/**
 * Moves the owner's headings below the export's own. An entry's highest heading
 * becomes level 4 and the others keep their distance from it, down to level 6.
 * Nothing else in the text changes, and "#" inside code is not a heading.
 */
export function shiftHeadings(body: string): string {
  const lines = splitLines(body);
  const headings = scanBlocks(lines).filter((block) => block.type === 'heading');
  if (headings.length === 0) return lines.join('\n');

  const shift = Math.max(0, TOP_LEVEL - Math.min(...headings.map((heading) => heading.level)));
  const result: string[] = [];
  let next = 0;
  for (const { start, end, level, style, text } of headings) {
    result.push(...lines.slice(next, start));
    const marks = '#'.repeat(Math.min(6, level + shift));
    // Underlined headings only exist at levels 1 and 2, so they change form.
    if (style === 'setext') result.push(`${marks} ${text.replace(/\s*\n\s*/g, ' ')}`);
    else result.push(lines[start]!.replace(/#+/, marks));
    next = end;
  }
  result.push(...lines.slice(next));
  return result.join('\n');
}
