import { scanBlocks, splitLines } from './blocks';
import { parseInline } from './inline';
import { parseMarkdown, plainText } from './parse';

const scan = (markdown: string) => scanBlocks(splitLines(markdown));
/** Spans as readable markup: <b>, <i>, <c>. */
const inline = (text: string) =>
  parseInline(text)
    .map((s) => [s.bold && 'b', s.italic && 'i', s.code && 'c'].filter(Boolean).reduce((t, tag) => `<${tag}>${t}</${tag}>`, s.text))
    .join('');
const kinds = (markdown: string) => scan(markdown).map((b) => ('text' in b ? `${b.type}:${b.text}` : b.type));

describe('blocks', () => {
  it('finds headings of every level, with their lines', () => {
    expect(scan('# One\n\n###### Six ##\nTitle\n=====\nSub\ntitle\n---')).toEqual([
      { type: 'heading', style: 'atx', level: 1, start: 0, end: 1, text: 'One' },
      { type: 'heading', style: 'atx', level: 6, start: 2, end: 3, text: 'Six' },
      { type: 'heading', style: 'setext', level: 1, start: 3, end: 5, text: 'Title' },
      { type: 'heading', style: 'setext', level: 2, start: 5, end: 8, text: 'Sub\ntitle' },
    ]);
  });

  it.each(['#work today', '####### seven', '    # indented four', '\\# escaped', 'text\n- '])('%j has no heading', (text) => {
    expect(scan(text).some((b) => b.type === 'heading')).toBe(false);
  });

  it('leaves code alone, even when the fence is never closed', () => {
    expect(kinds('```js\n# not a heading\n- nor a list\n```\nafter')).toEqual(['code:# not a heading\n- nor a list', 'paragraph:after']);
    expect(kinds('~~~\n# still code\n```')).toEqual(['code:# still code\n```']);
    expect(kinds('```inline``` words')).toEqual(['paragraph:```inline``` words']);
  });

  it('keeps line breaks within a paragraph, and splits on blank lines', () => {
    expect(kinds('one\ntwo\n\n\nthree')).toEqual(['paragraph:one\ntwo', 'paragraph:three']);
    expect(kinds('one\r\ntwo')).toEqual(['paragraph:one\ntwo']);
  });

  it('nests lists by indentation and lets items run on', () => {
    const items = scan('- a\n  - b\n    more b\n    - c\n- d\n1. e\n2) f').map((b) => (b.type === 'item' ? [b.depth, b.marker, b.text] : b.type));
    expect(items).toEqual([
      [0, '-', 'a'],
      [1, '-', 'b\nmore b'],
      [2, '-', 'c'],
      [0, '-', 'd'],
      [0, '1.', 'e'],
      [0, '2)', 'f'],
    ]);
  });

  it('does not mistake prose for a list', () => {
    expect(kinds('I was born in\n1990. A good year.')).toEqual(['paragraph:I was born in\n1990. A good year.']);
    expect(kinds('-5 degrees\n*hello* there')).toEqual(['paragraph:-5 degrees\n*hello* there']);
    expect(kinds('to buy:\n- rice')).toEqual(['paragraph:to buy:', 'item:rice']);
  });

  it('knows a rule from a list, bold text and an underline', () => {
    expect(kinds('***\n\n- - -\n\n___')).toEqual(['rule', 'rule', 'rule']);
    expect(kinds('**a**')).toEqual(['paragraph:**a**']);
  });

  it('gathers quotes', () => {
    expect(kinds('> one\n>two\nthree')).toEqual(['quote:one\ntwo', 'paragraph:three']);
  });

  it('accounts for every line that is not blank exactly once', () => {
    const text = '# a\nb\n---\n\n- c\n  d\n> e\n\n```\nf\n\ng\n```\n1. h\n***\nlast';
    const seen = scan(text).flatMap((b) => Array.from({ length: b.end - b.start }, (_, i) => b.start + i));
    const all = splitLines(text).flatMap((line, i) => (line === '' && i !== 10 ? [] : [i]));
    expect(seen).toEqual(all);
  });
});

describe('inline', () => {
  it.each([
    ['plain', 'plain'],
    ['*i* and **b**', '<i>i</i> and <b>b</b>'],
    ['_i_ and __b__', '<i>i</i> and <b>b</b>'],
    ['***both***', '<i><b>both</b></i>'],
    ['**bold *both* bold**', '<b>bold </b><i><b>both</b></i><b> bold</b>'],
    ['*it **both** it*', '<i>it </i><i><b>both</b></i><i> it</i>'],
    ['**two\nlines**', '<b>two\nlines</b>'],
    ["(*yes*), '**no**'!", "(<i>yes</i>), '<b>no</b>'!"],
    ['2 * 3 * 4 and 5*6', '2 * 3 * 4 and 5*6'],
    ['snake_case_name', 'snake_case_name'],
    ['**never closed', '**never closed'],
    ['*a **b*', '*a *<i>b</i>'], // the nearest opener wins, as in CommonMark
    ['*foo**bar*', '<i>foo**bar</i>'],
    ['\\*not\\* it, a\\b', '*not* it, a\\b'],
    ['`*code*` ``a`b`` ` x `', '<c>*code*</c> <c>a`b</c> <c>x</c>'],
    ['`open *i*', '`open <i>i</i>'],
    ['**🙂** *é*', '<b>🙂</b> <i>é</i>'],
    ['', ''],
  ])('%j', (text, expected) => {
    expect(inline(text)).toBe(expected);
  });

  it('stays quick on hostile input', () => {
    const started = Date.now();
    parseInline('*a '.repeat(5000));
    parseInline('a* '.repeat(5000));
    parseInline('`'.repeat(5000) + ' ' + '`a'.repeat(2000));
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('parseMarkdown and plainText', () => {
  it('draws every bullet the same and keeps typed numbers', () => {
    expect(parseMarkdown('* a\n+ b\n7. c').map((b) => b.type === 'item' && b.marker)).toEqual(['•', '•', '7.']);
  });

  it('shows a lone # rather than an empty heading', () => {
    expect(parseMarkdown('##')).toEqual([{ type: 'paragraph', spans: [{ text: '##' }] }]);
  });

  it('strips the marks for previews', () => {
    expect(plainText("## What I'd do *differently*\n\n- Ask for **a day**\n\n---\n\nthen `rest`")).toBe(
      "What I'd do differently\n• Ask for a day\nthen rest",
    );
    expect(plainText('  \n')).toBe('');
  });
});
