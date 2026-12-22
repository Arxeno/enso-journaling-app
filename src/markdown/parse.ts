/** Light Markdown ready to draw. Anything not recognised is shown as typed. */
import { scanBlocks, splitLines } from './blocks';
import { parseInline, type Span } from './inline';

export type Block =
  | { type: 'heading'; level: number; spans: Span[] }
  | { type: 'item'; depth: number; marker: string; spans: Span[] }
  | { type: 'paragraph' | 'quote'; spans: Span[] }
  | { type: 'code'; text: string }
  | { type: 'rule' };

export function parseMarkdown(markdown: string): Block[] {
  const lines = splitLines(markdown);
  return scanBlocks(lines).map((raw): Block => {
    switch (raw.type) {
      case 'rule':
        return { type: 'rule' };
      case 'code':
        return { type: 'code', text: raw.text };
      case 'heading':
        // A lone "##" has nothing to head, so show the marks themselves.
        if (raw.text === '') return { type: 'paragraph', spans: [{ text: lines[raw.start]!.trim() }] };
        return { type: 'heading', level: raw.level, spans: parseInline(raw.text) };
      case 'item':
        return {
          type: 'item',
          depth: raw.depth,
          marker: /^\d/.test(raw.marker) ? raw.marker : '•',
          spans: parseInline(raw.text),
        };
      default:
        return { type: raw.type, spans: parseInline(raw.text) };
    }
  });
}

/** The words without their Markdown, one block per line, for short previews. */
export function plainText(markdown: string): string {
  return parseMarkdown(markdown)
    .map((block) => {
      if (block.type === 'rule') return '';
      if (block.type === 'code') return block.text;
      const text = block.spans.map((span) => span.text).join('');
      return block.type === 'item' ? `${block.marker} ${text}` : text;
    })
    .filter((text) => text.trim() !== '')
    .join('\n');
}
