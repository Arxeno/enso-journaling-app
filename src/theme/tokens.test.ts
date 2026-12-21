import { AA_NON_TEXT, AA_TEXT, contrastRatio, relativeLuminance } from './contrast';
import { motion, motionDuration, resolveTheme, themes, writingStyle, writingSizes } from './tokens';

describe('contrast', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('rejects malformed colours', () => {
    expect(() => relativeLuminance('#FFF')).toThrow();
  });
});

describe.each(Object.values(themes))('$name theme', ({ colors }) => {
  it.each(['ink', 'inkFresh', 'stone', 'moss'] as const)('%s meets AA for text on paper', (key) => {
    expect(contrastRatio(colors[key], colors.paper)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('seal meets AA for graphics on paper', () => {
    expect(contrastRatio(colors.seal, colors.paper)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it('fresh ink is stronger than settled ink', () => {
    expect(contrastRatio(colors.inkFresh, colors.paper)).toBeGreaterThan(contrastRatio(colors.ink, colors.paper));
  });

  it('hairline stays quiet (decorative, below text contrast)', () => {
    expect(contrastRatio(colors.hairline, colors.paper)).toBeLessThan(AA_NON_TEXT);
  });
});

describe('PRD colours are used verbatim', () => {
  it('washi', () => {
    expect(themes.washi.colors).toMatchObject({ paper: '#F4F1EA', ink: '#2B2A27', stone: '#6F6A61', moss: '#5E6B4E' });
  });
  it('sumi', () => {
    expect(themes.sumi.colors).toMatchObject({ paper: '#1A1917', ink: '#E6E1D6', stone: '#9C968B', moss: '#9DAE88' });
  });
  it('seal', () => {
    expect(themes.washi.colors.seal).toBe('#B5432F');
    expect(themes.sumi.colors.seal).toBe('#B5432F');
  });
});

describe('resolveTheme', () => {
  it('follows the system when asked', () => {
    expect(resolveTheme('system', 'dark').name).toBe('sumi');
    expect(resolveTheme('system', 'light').name).toBe('washi');
    expect(resolveTheme('system', null).name).toBe('washi');
  });
  it('an explicit choice wins over the system', () => {
    expect(resolveTheme('sumi', 'light').name).toBe('sumi');
    expect(resolveTheme('washi', 'dark').name).toBe('washi');
  });
});

describe('type', () => {
  it('writing is 19 pt serif with 1.65 line height by default', () => {
    expect(writingStyle('medium')).toEqual({ fontFamily: 'Newsreader', fontSize: 19, lineHeight: 31, fontWeight: '400' });
  });
  it('text sizes grow', () => {
    expect(writingSizes.small).toBeLessThan(writingSizes.medium);
    expect(writingSizes.medium).toBeLessThan(writingSizes.large);
  });
});

describe('motion', () => {
  it('ordinary transitions stay within 300–600 ms', () => {
    for (const ms of [motion.fade, motion.settle, motion.slow]) {
      expect(ms).toBeGreaterThanOrEqual(300);
      expect(ms).toBeLessThanOrEqual(600);
    }
  });
  it('signature timings match the PRD', () => {
    expect(motion.closingCircle).toBe(800);
    expect(motion.ensoIntro).toBe(1200);
    expect(motion.inkDry).toBe(3000);
    expect(motion.chromeIdle).toBe(3000);
  });
  it('reduce motion shortens everything to a brief fade', () => {
    expect(motionDuration(800, true)).toBeLessThanOrEqual(150);
    expect(motionDuration(800, false)).toBe(800);
  });
});
