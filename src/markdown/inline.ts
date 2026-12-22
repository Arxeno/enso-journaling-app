/**
 * Bold, italic and code within a line, as flat spans. Implements CommonMark's
 * emphasis rules, so "2 * 3 * 4", snake_case and an unclosed ** stay as typed.
 */
export interface Span {
  text: string;
  bold?: true;
  italic?: true;
  code?: true;
}

interface Node extends Span {
  /** Set on runs of * or _ that may still open or close emphasis. */
  run?: { char: string; length: number; canOpen: boolean; canClose: boolean };
}

const ESCAPABLE = /[!-/:-@[-`{-~]/;
const SPACE = /\s/;
const PUNCTUATION = /[\p{P}\p{S}]/u;

export function parseInline(text: string): Span[] {
  const nodes = tokenize(text);
  resolveEmphasis(nodes);

  const spans: Span[] = [];
  for (const { run, ...span } of nodes) {
    if (run) span.text = run.char.repeat(run.length);
    if (span.text === '') continue;
    const last = spans[spans.length - 1];
    if (last && last.bold === span.bold && last.italic === span.italic && last.code === span.code) last.text += span.text;
    else spans.push(span);
  }
  return spans;
}

function tokenize(text: string): Node[] {
  const nodes: Node[] = [];
  let plain = '';
  const endPlain = () => {
    if (plain) nodes.push({ text: plain });
    plain = '';
  };

  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === '\\' && i + 1 < text.length && ESCAPABLE.test(text[i + 1]!)) {
      plain += text[i + 1]!;
      i += 2;
    } else if (c === '`') {
      const ticks = runLength(text, i);
      const close = findTicks(text, i + ticks, ticks);
      if (close === -1) {
        plain += text.slice(i, i + ticks);
        i += ticks;
      } else {
        endPlain();
        nodes.push({ text: text.slice(i + ticks, close).replace(/^ (.*\S.*) $/s, '$1'), code: true });
        i = close + ticks;
      }
    } else if (c === '*' || c === '_') {
      const length = runLength(text, i);
      endPlain();
      nodes.push({ text: '', run: { char: c, length, ...flanking(c, text[i - 1] ?? ' ', text[i + length] ?? ' ') } });
      i += length;
    } else {
      plain += c;
      i++;
    }
  }
  endPlain();
  return nodes;
}

function runLength(text: string, from: number): number {
  let end = from;
  while (text[end] === text[from]) end++;
  return end - from;
}

/** Where the next run of exactly `length` backticks starts, or -1. */
function findTicks(text: string, from: number, length: number): number {
  for (let i = text.indexOf('`', from); i !== -1; i = text.indexOf('`', i)) {
    const found = runLength(text, i);
    if (found === length) return i;
    i += found;
  }
  return -1;
}

function flanking(char: string, before: string, after: string): { canOpen: boolean; canClose: boolean } {
  const left = !SPACE.test(after) && (!PUNCTUATION.test(after) || SPACE.test(before) || PUNCTUATION.test(before));
  const right = !SPACE.test(before) && (!PUNCTUATION.test(before) || SPACE.test(after) || PUNCTUATION.test(after));
  if (char === '*') return { canOpen: left, canClose: right };
  return {
    canOpen: left && (!right || PUNCTUATION.test(before)),
    canClose: right && (!left || PUNCTUATION.test(after)),
  };
}

function resolveEmphasis(nodes: Node[]): void {
  for (let c = 0; c < nodes.length; c++) {
    const closer = nodes[c]!.run;
    if (!closer?.canClose) continue;
    while (closer.length > 0) {
      const o = findOpener(nodes, c);
      if (o === -1) break;
      const opener = nodes[o]!.run!;
      const strong = opener.length >= 2 && closer.length >= 2;
      for (let k = o + 1; k < c; k++) {
        const inside = nodes[k]!;
        if (strong) inside.bold = true;
        else inside.italic = true;
        // Emphasis can't overlap: runs caught in between are now plain text.
        if (inside.run) inside.run = { ...inside.run, canOpen: false, canClose: false };
      }
      opener.length -= strong ? 2 : 1;
      closer.length -= strong ? 2 : 1;
    }
  }
}

function findOpener(nodes: Node[], closerIndex: number): number {
  const closer = nodes[closerIndex]!.run!;
  for (let i = closerIndex - 1; i >= 0; i--) {
    const run = nodes[i]!.run;
    if (!run || !run.canOpen || run.char !== closer.char || run.length === 0) continue;
    // CommonMark's "rule of three" keeps "*a**b*" from pairing up wrongly.
    const ambiguous = run.canClose || closer.canOpen;
    if (ambiguous && (run.length + closer.length) % 3 === 0 && (run.length % 3 !== 0 || closer.length % 3 !== 0)) continue;
    return i;
  }
  return -1;
}
