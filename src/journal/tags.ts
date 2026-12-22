/**
 * Inline #tags, read from the text on save. The text itself is never changed.
 *
 * A tag starts at the beginning of a line or after a space or opening
 * punctuation, and holds letters, digits, "-" and "_" with at least one letter.
 * So "# heading", "issue #12", "page.html#top" and code are not tags.
 */
const FENCED_CODE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[`~]*[ \t]*$|$(?![\s\S]))/gm;
const INLINE_CODE = /(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g;
const TAG = /(?<![\p{L}\p{N}\p{M}_#&/.=?%-])#([\p{L}\p{N}\p{M}_-]+)/gu;
const HAS_LETTER = /\p{L}/u;

/** Tag names in the order they first appear, lowercase, without "#" or repeats. */
export function extractTags(markdown: string): string[] {
  if (!markdown.includes('#')) return [];
  const prose = markdown.replace(FENCED_CODE, '\n').replace(INLINE_CODE, ' ');
  const names = new Set<string>();
  for (const [, raw = ''] of prose.matchAll(TAG)) {
    const name = raw.replace(/^[-_]+|[-_]+$/g, '').normalize('NFC').toLowerCase();
    if (HAS_LETTER.test(name)) names.add(name);
  }
  return [...names];
}
