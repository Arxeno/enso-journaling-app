/**
 * Word count for entries, stored with each one and summed in the export preview.
 *
 * - A word is a run of letters and digits. An apostrophe or hyphen inside it
 *   ("don't", "mid-day") and separators inside a number ("1,000", "07:12") don't split it.
 * - Chinese and Japanese characters count one each, since those scripts don't
 *   put spaces between words.
 * - Markdown symbols and list numbers ("1.") don't count.
 */
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
/** Letters and digits, each with any accents or vowel signs attached to it. */
const WORD = /(?:[\p{L}\p{N}]\p{M}*)+(?:(?:['’-]|(?<=\p{N})[.,:](?=\p{N}))(?:[\p{L}\p{N}]\p{M}*)+)*/gu;
const LIST_NUMBER = /^[ \t]*\d+[.)](?=[ \t])/gm;

export function countWords(markdown: string): number {
  return markdown.replace(LIST_NUMBER, '').replace(SPACELESS, ' x ').match(WORD)?.length ?? 0;
}
