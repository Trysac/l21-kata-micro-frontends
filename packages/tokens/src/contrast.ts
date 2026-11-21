/** WCAG 2.2 relative luminance and contrast ratio for #rrggbb colours. */

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new RangeError(`expected #rrggbb, got ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text/background pairs used by the UI and the minimum ratio each must meet. */
export const PAIRS: readonly { fg: string; bg: string; min: number; use: string }[] = [
  { fg: 'text', bg: 'bg', min: 4.5, use: 'body text' },
  { fg: 'text', bg: 'surface', min: 4.5, use: 'card text' },
  { fg: 'text', bg: 'surface-2', min: 4.5, use: 'panel text' },
  { fg: 'text-muted', bg: 'bg', min: 4.5, use: 'secondary text' },
  { fg: 'text-muted', bg: 'surface', min: 4.5, use: 'secondary text on cards' },
  { fg: 'text-muted', bg: 'surface-2', min: 4.5, use: 'secondary text on panels' },
  { fg: 'accent', bg: 'bg', min: 4.5, use: 'links' },
  { fg: 'accent', bg: 'surface', min: 4.5, use: 'links on cards' },
  { fg: 'accent-strong', bg: 'accent-soft', min: 4.5, use: 'chips' },
  { fg: 'on-accent', bg: 'accent', min: 4.5, use: 'primary buttons' },
  { fg: 'success', bg: 'surface', min: 4.5, use: 'stock: in' },
  { fg: 'warning', bg: 'surface', min: 4.5, use: 'stock: low' },
  { fg: 'danger', bg: 'surface', min: 4.5, use: 'errors' },
  { fg: 'band-text', bg: 'band-bg', min: 4.5, use: 'demo band' },
  { fg: 'border', bg: 'surface', min: 3, use: 'form field borders (non-text)' },
  { fg: 'focus', bg: 'bg', min: 3, use: 'focus ring (non-text)' },
  { fg: 'focus', bg: 'surface', min: 3, use: 'focus ring on cards (non-text)' },
];
