import { useMemo } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { space, type TextStyleToken } from '@/theme/tokens';

import type { Span } from './inline';
import { parseMarkdown, type Block } from './parse';

/** Heading sizes relative to the writing, from level 1. Deeper ones differ by weight alone. */
const HEADING_SCALE = [1.42, 1.26, 1.12, 1, 1, 1] as const;

/** W4 in the reading view: an entry's light Markdown, drawn in the writing face. */
export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <View>
      {blocks.map((block, i) => (
        <View key={i} style={{ marginTop: i === 0 ? 0 : gap(blocks[i - 1]!, block) }}>
          <BlockView block={block} />
        </View>
      ))}
    </View>
  );
}

function gap(above: Block, below: Block): number {
  if (above.type === 'item' && below.type === 'item') return space.xs;
  if (above.type === 'heading') return space.s;
  return below.type === 'heading' ? space.l : space.m;
}

function BlockView({ block }: { block: Block }) {
  const { colors, writing } = useTheme();
  const text: TextStyle = { ...writing, color: colors.ink };

  switch (block.type) {
    case 'heading':
      return (
        <Text accessibilityRole="header" style={[text, scaled(writing, HEADING_SCALE[block.level - 1] ?? 1), styles.bold]}>
          <Spans spans={block.spans} />
        </Text>
      );
    case 'item':
      return (
        <View style={[styles.item, { paddingLeft: block.depth * space.l }]}>
          <Text style={[text, styles.marker, { color: colors.stone }]}>{block.marker}</Text>
          <Text style={[text, styles.itemText]}>
            <Spans spans={block.spans} />
          </Text>
        </View>
      );
    case 'quote':
      return (
        <View style={[styles.quote, { borderLeftColor: colors.hairline }]}>
          <Text style={[text, { color: colors.stone }]}>
            <Spans spans={block.spans} />
          </Text>
        </View>
      );
    case 'code':
      return <Text style={[text, styles.code]}>{block.text}</Text>;
    case 'rule':
      return (
        <Text style={[text, styles.rule, { color: colors.stone }]} importantForAccessibility="no">
          · · ·
        </Text>
      );
    default:
      return (
        <Text style={text}>
          <Spans spans={block.spans} />
        </Text>
      );
  }
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((span, i) =>
    span.bold || span.italic || span.code ? (
      <Text key={i} style={[span.bold && styles.bold, span.italic && styles.italic, span.code && styles.code]}>
        {span.text}
      </Text>
    ) : (
      span.text
    ),
  );
}

function scaled(writing: TextStyleToken, scale: number): TextStyle {
  return { fontSize: Math.round(writing.fontSize * scale), lineHeight: Math.round(writing.lineHeight * (scale > 1 ? scale * 0.9 : 1)) };
}

const styles = StyleSheet.create({
  bold: { fontWeight: '600' },
  italic: { fontStyle: 'italic' },
  // The phone's own fixed-width face; no font is worth bundling for this.
  code: { fontFamily: 'monospace', fontSize: 15 },
  item: { flexDirection: 'row' },
  marker: { minWidth: space.l },
  itemText: { flex: 1 },
  quote: { borderLeftWidth: 2, paddingLeft: space.m },
  rule: { textAlign: 'center' },
});
