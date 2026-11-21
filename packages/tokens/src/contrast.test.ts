import { describe, expect, it } from 'vitest';
import { contrast, hexToRgb, luminance, PAIRS } from './contrast.ts';
import { dark, light } from './tokens.ts';

describe('contrast', () => {
  it('known ratios', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(luminance('#ffffff')).toBeCloseTo(1, 5);
    expect(hexToRgb('#a3432a')).toEqual([163, 67, 42]);
    expect(() => hexToRgb('red')).toThrow();
  });
  for (const [name, theme] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    it.each(PAIRS)(`${name}: $fg on $bg ≥ $min ($use)`, ({ fg, bg, min }) => {
      const a = theme[fg as keyof typeof theme];
      const b = theme[bg as keyof typeof theme];
      expect(contrast(a, b)).toBeGreaterThanOrEqual(min);
    });
  }
});
