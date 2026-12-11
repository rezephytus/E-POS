export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface DerivedAccentTokens {
  hex: string;
  hoverHex: string;
  softDarkHex: string;
  softLightHex: string;
  onAccentHex: '#000000' | '#ffffff';
}

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex) ?? '#07b1db';
  const num = parseInt(normalized.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hexToHsl(hex: string): HslColor {
  const {r, g, b} = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return {h: 0, s: 0, l: Math.round(l * 100)};
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  if (sat === 0) {
    const val = Math.round(light * 255);
    return rgbToHex(val, val, val);
  }

  const hueToRgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const hNorm = hue / 360;

  const r = hueToRgb(p, q, hNorm + 1 / 3) * 255;
  const g = hueToRgb(p, q, hNorm) * 255;
  const b = hueToRgb(p, q, hNorm - 1 / 3) * 255;

  return rgbToHex(r, g, b);
}

export function getRelativeLuminance(hex: string): number {
  const {r, g, b} = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function deriveCustomAccentTokens(inputHex: string): DerivedAccentTokens {
  const hex = normalizeHex(inputHex) ?? '#07b1db';
  const hsl = hexToHsl(hex);
  const lum = getRelativeLuminance(hex);

  const hoverLightness = hsl.l < 82 ? Math.min(92, hsl.l + 8) : Math.max(18, hsl.l - 8);
  const hoverHex = hslToHex(hsl.h, hsl.s, hoverLightness);

  const softDarkHex = hslToHex(
    hsl.h,
    Math.max(hsl.s, 45),
    Math.max(hsl.l, 70),
  );
  const softLightHex = hslToHex(
    hsl.h,
    Math.max(hsl.s, 50),
    Math.min(hsl.l, 34),
  );

  return {
    hex,
    hoverHex,
    softDarkHex,
    softLightHex,
    onAccentHex: lum > 0.28 ? '#000000' : '#ffffff',
  };
}
