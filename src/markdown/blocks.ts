/**
 * Finds the block structure of light Markdown: which lines are headings, list
 * items, quotes, code and so on. It keeps line numbers, so the export can shift
 * headings in the original text without touching anything else.
 *
 * It follows CommonMark where the two overlap, so what Ensō shows as a heading is
 * what any other Markdown reader, or an AI, will take for one.
 */
interface Lines {
  /** First line of the block. */
  start: number;
  /** Line after its last. */
  end: number;
}

export type RawBlock = Lines &
  (
    | { type: 'heading'; level: number; style: 'atx' | 'setext'; text: string }
    | { type: 'item'; depth: number; marker: string; text: string }
    | { type: 'paragraph' | 'quote' | 'code'; text: string }
    | { type: 'rule' }
  );

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const CLOSING_HASHES = /(?:^|[ \t]+)#+[ \t]*$/;
/**
 * CommonMark also accepts a single "-", but in a journal that is an empty bullet
 * waiting for its text, not a heading.
 */
const SETEXT_UNDERLINE = /^ {0,3}(={2,}|-{2,})[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
const QUOTE = /^ {0,3}> ?(.*)$/;
const BLANK = /^[ \t]*$/;

export function splitLines(markdown: string): string[] {
  return markdown.split(/\r\n|\r|\n/);
}

export function scanBlocks(lines: readonly string[]): RawBlock[] {
  const blocks: RawBlock[] = [];
  /** Indentation of each open list level. */
  let indents: number[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const start = i;
    if (BLANK.test(line)) {
      i++;
      continue;
    }

    const fence = openingFence(line);
    if (fence) {
      i++;
      const from = i;
      while (i < lines.length && !closesFence(lines[i]!, fence)) i++;
      const text = lines.slice(from, i).join('\n');
      i = Math.min(i + 1, lines.length);
      blocks.push({ type: 'code', start, end: i, text });
      indents = [];
      continue;
    }

    const atx = ATX_HEADING.exec(line);
    if (atx) {
      i++;
      const text = (atx[2] ?? '').replace(CLOSING_HASHES, '').trim();
      blocks.push({ type: 'heading', style: 'atx', level: atx[1]!.length, start, end: i, text });
      indents = [];
      continue;
    }

    if (RULE.test(line)) {
      i++;
      blocks.push({ type: 'rule', start, end: i });
      indents = [];
      continue;
    }

    const quote = QUOTE.exec(line);
    if (quote) {
      const text: string[] = [];
      for (let q: RegExpExecArray | null = quote; q; q = i < lines.length ? QUOTE.exec(lines[i]!) : null) {
        text.push(q[1]!);
        i++;
      }
      blocks.push({ type: 'quote', start, end: i, text: text.join('\n') });
      indents = [];
      continue;
    }

    const item = ITEM.exec(line);
    if (item) {
      const indent = width(item[1]!);
      while (indents.length > 0 && indent < indents[indents.length - 1]!) indents.pop();
      if (indents.length === 0 || indent >= indents[indents.length - 1]! + 2) indents.push(indent);
      i++;
      const text = [item[3]!];
      while (i < lines.length && continues(lines[i]!, 'item')) text.push(lines[i++]!.trim());
      blocks.push({ type: 'item', depth: indents.length - 1, marker: item[2]!, start, end: i, text: text.join('\n') });
      continue;
    }

    // A paragraph, unless the line after it underlines it into a heading.
    i++;
    indents = [];
    let level = 0;
    while (i < lines.length && level === 0) {
      const next = lines[i]!;
      const underline = SETEXT_UNDERLINE.exec(next);
      if (underline) level = underline[1]!.startsWith('=') ? 1 : 2;
      else if (!continues(next, 'paragraph')) break;
      i++;
    }
    if (level > 0) {
      const text = lines.slice(start, i - 1).join('\n').trim();
      blocks.push({ type: 'heading', style: 'setext', level, start, end: i, text });
    } else {
      blocks.push({ type: 'paragraph', start, end: i, text: lines.slice(start, i).join('\n') });
    }
  }
  return blocks;
}

/** Whether a line carries on the paragraph or list item above it. */
function continues(line: string, above: 'paragraph' | 'item'): boolean {
  if (BLANK.test(line) || openingFence(line) || ATX_HEADING.test(line) || RULE.test(line) || QUOTE.test(line)) return false;
  const item = ITEM.exec(line);
  if (!item) return true;
  // "…born in\n1990. A good year" is prose: mid-paragraph, only "1." can start a numbered list.
  return above === 'paragraph' && /^\d/.test(item[2]!) && !/^1[.)]$/.test(item[2]!);
}

function openingFence(line: string): string | null {
  const match = FENCE.exec(line);
  // `` ```code``` `` on one line is inline code, not a fence.
  if (!match || (match[1]!.startsWith('`') && match[2]!.includes('`'))) return null;
  return match[1]!;
}

function closesFence(line: string, opening: string): boolean {
  const match = FENCE.exec(line);
  return !!match && BLANK.test(match[2]!) && match[1]!.length >= opening.length && match[1]![0] === opening[0];
}

function width(indent: string): number {
  let columns = 0;
  for (const c of indent) columns += c === '\t' ? 4 - (columns % 4) : 1;
  return columns;
}
