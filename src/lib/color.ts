// Colour science: sRGB <-> Lab, CIEDE2000, hue helpers.
export type RGB = [number, number, number];
export type Lab = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

export function isHex(s: string) {
  return /^#?[0-9a-f]{6}$/i.test(s.trim());
}

const lin = (v: number) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function rgbToXyz([r, g, b]: RGB): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  return [
    R * 0.4124564 + G * 0.3575761 + B * 0.1804375,
    R * 0.2126729 + G * 0.7151522 + B * 0.072175,
    R * 0.0193339 + G * 0.119192 + B * 0.9503041,
  ];
}

export function xyzToLab([x, y, z]: [number, number, number]): Lab {
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x / 0.95047), fy = f(y / 1.0), fz = f(z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export const rgbToLab = (c: RGB): Lab => xyzToLab(rgbToXyz(c));
export const hexToLab = (h: string): Lab => rgbToLab(hexToRgb(h));

const rad = Math.PI / 180;
export function deltaE2000(l1: Lab, l2: Lab): number {
  const [L1, a1, b1] = l1, [L2, a2, b2] = l2;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G);
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h1p = (Math.atan2(b1, a1p) / rad + 360) % 360;
  const h2p = (Math.atan2(b2, a2p) / rad + 360) % 360;
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp += h1p + h2p < 360 ? 360 : -360;
    hbp /= 2;
  }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) +
    0.32 * Math.cos((3 * hbp + 6) * rad) - 0.2 * Math.cos((4 * hbp - 63) * rad);
  const dTh = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}

export function labHue([, a, b]: Lab) {
  return (Math.atan2(b, a) / rad + 360) % 360;
}
export function labChroma([, a, b]: Lab) {
  return Math.hypot(a, b);
}

export function verdict(de: number): { label: string; tone: 'ok' | 'mid' | 'far' } {
  if (de < 1) return { label: 'Identique à l’œil', tone: 'ok' };
  if (de < 2.5) return { label: 'Quasi identique', tone: 'ok' };
  if (de < 5) return { label: 'Très proche', tone: 'mid' };
  if (de < 10) return { label: 'Proche', tone: 'mid' };
  return { label: 'Éloigné', tone: 'far' };
}

/** Readable text colour on top of a swatch. */
export function inkOn(hex: string) {
  return hexToLab(hex)[0] > 60 ? '#0B121F' : '#F2F6F9';
}

export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}

export function hslToHex(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

export function labToRgb([L, a, b]: Lab): { rgb: RGB; inGamut: boolean } {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047, Y = inv(fy), Z = inv(fz) * 1.08883;
  const lr = X * 3.2404542 + Y * -1.5371385 + Z * -0.4985314;
  const lg = X * -0.969266 + Y * 1.8760108 + Z * 0.041556;
  const lb = X * 0.0556434 + Y * -0.2040259 + Z * 1.0572252;
  const g = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255;
  const rgb: RGB = [g(lr), g(lg), g(lb)];
  const inGamut = rgb.every((v) => v >= -0.5 && v <= 255.5);
  return { rgb, inGamut };
}
export const lchToLab = (L: number, C: number, h: number): Lab => [L, C * Math.cos(h * rad), C * Math.sin(h * rad)];

/** French colour name from Lab, good enough to say "il te manque du jaune". */
export function hueName(l: Lab): string {
  const C = labChroma(l), h = labHue(l), L = l[0];
  if (C < 10) return L > 80 ? 'blanc cassé' : L < 25 ? 'noir' : 'gris';
  if (h >= 35 && h < 95 && L < 55) return C < 25 ? 'brun terne' : 'brun';
  if (h >= 95 && h < 125 && L < 50) return 'kaki';
  // Lab hue of sRGB primaries: red ≈ 40°, yellow ≈ 103°, green ≈ 136°, cyan ≈ 197°, blue ≈ 306°, magenta ≈ 328°
  const names: [number, string][] = [
    [20, 'magenta'], [50, 'rouge'], [78, 'orange'], [93, 'jaune orangé'], [112, 'jaune'], [130, 'vert-jaune'],
    [170, 'vert'], [195, 'vert d’eau'], [230, 'turquoise'], [265, 'bleu ciel'], [300, 'bleu'], [315, 'bleu-violet'], [340, 'violet'], [360, 'magenta'],
  ];
  const n = names.find(([lim]) => h < lim)![1];
  if (L > 78 && C < 45) return n === 'rouge' || n === 'magenta' ? 'rose' : n + ' pâle';
  return n;
}
