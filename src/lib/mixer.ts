// Paint mixing engine. Spectral upsampling + Kubelka–Munk (single-constant)
// via spectral.js (MIT). Shared by the worker and the main thread.
// @ts-ignore — UMD module without types
import * as spectral from 'spectral.js';
import { deltaE2000, hexToLab, labChroma, labHue, xyzToLab, type Lab } from './color';

export interface Cand { id: string; h: string }
export interface MixItem { id: string; drops: number }
export interface MixResult { items: MixItem[]; hex: string; de: number; score: number }
export interface SearchOpts { maxPaints: 1 | 2 | 3; maxDrops: number; missing?: string[] }

type SC = { KS: number[]; luminance: number };
const cc = new Map<string, SC>();
function col(h: string): SC {
  let c = cc.get(h);
  if (!c) { c = new spectral.Color(h) as SC; cc.set(h, c); }
  return c;
}

const SIZE = 38;
const R = new Array(SIZE);
/** Mix by drop count. Concentration = drops × √luminance: an empirical tinting
 *  strength so that dark pigments dominate (as in real acrylics) without the
 *  pure-KM overshoot where 1 black + 1 white is almost black. */
export function mixLab(items: { h: string; drops: number }[]): { lab: Lab; hex: string } {
  const cs = items.map((i) => [col(i.h), i.drops * Math.sqrt(col(i.h).luminance)] as const);
  for (let k = 0; k < SIZE; k++) {
    let ks = 0, t = 0;
    for (const [c, w] of cs) { ks += c.KS[k] * w; t += w; }
    const x = ks / t;
    R[k] = 1 + x - Math.sqrt(x * x + 2 * x);
  }
  const out = new spectral.Color(R.slice());
  const lab = xyzToLab(out.XYZ as [number, number, number]);
  return { lab, hex: (out.toString() as string).toUpperCase() };
}

function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : a; }

export function search(target: string, cands: Cand[], opts: SearchOpts, progress?: (p: number) => void) {
  const T = hexToLab(target);
  const labs = new Map<string, Lab>();
  for (const c of cands) labs.set(c.id, hexToLab(c.h));
  const hexOf = new Map(cands.map((c) => [c.id, c.h]));
  const missing = new Set(opts.missing || []);

  // Singles
  const singles = cands.map((c) => ({ c, de: deltaE2000(T, labs.get(c.id)!) })).sort((a, b) => a.de - b.de);
  const singleRes: MixResult[] = singles.slice(0, 15).map(({ c, de }) => ({
    items: [{ id: c.id, drops: 1 }], hex: c.h, de, score: de + (missing.has(c.id) ? 0.8 : 0),
  }));
  if (opts.maxPaints === 1 || cands.length < 2) return { singles: singleRes, mixes: [] as MixResult[] };

  // Candidate pool: the nearest paints, plus the "building blocks" a painter
  // would reach for — the most saturated paint of each hue sector, and the
  // lightest/darkest/neutral paints for tinting and shading.
  const pool = new Set<string>(singles.slice(0, 26).map((s) => s.c.id));
  const sectors = new Map<number, { id: string; ch: number }[]>();
  for (const c of cands) {
    const l = labs.get(c.id)!;
    const ch = labChroma(l);
    if (ch < 18 || l[0] < 15 || l[0] > 92) continue;
    const s = Math.floor(labHue(l) / 30);
    const arr = sectors.get(s) || [];
    arr.push({ id: c.id, ch });
    sectors.set(s, arr);
  }
  for (const arr of sectors.values()) arr.sort((a, b) => b.ch - a.ch).slice(0, 2).forEach((x) => pool.add(x.id));
  const byL = [...cands].sort((a, b) => labs.get(a.id)![0] - labs.get(b.id)![0]);
  byL.slice(0, 3).forEach((c) => pool.add(c.id));
  byL.slice(-3).forEach((c) => pool.add(c.id));
  const neutrals = cands.filter((c) => labChroma(labs.get(c.id)!) < 6)
    .sort((a, b) => Math.abs(labs.get(a.id)![0] - T[0]) - Math.abs(labs.get(b.id)![0] - T[0])).slice(0, 3);
  neutrals.forEach((c) => pool.add(c.id));
  const P = [...pool];

  const penalty = (items: MixItem[]) => {
    const drops = items.reduce((s, i) => s + i.drops, 0);
    return 0.35 * (items.length - 1) + 0.04 * drops + items.filter((i) => missing.has(i.id)).length * 0.8;
  };
  const evalMix = (items: MixItem[]): MixResult => {
    const { lab, hex } = mixLab(items.map((i) => ({ h: hexOf.get(i.id)!, drops: i.drops })));
    const de = deltaE2000(T, lab);
    return { items, hex, de, score: de + penalty(items) };
  };

  const D = Math.max(2, Math.min(10, opts.maxDrops));
  const ratios2: [number, number][] = [];
  for (let a = 1; a <= D; a++) for (let b = 1; b <= D; b++) if (gcd(a, b) === 1) ratios2.push([a, b]);

  const pairs: MixResult[] = [];
  const total = (P.length * (P.length - 1)) / 2;
  let n = 0;
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      let best: MixResult | null = null;
      for (const [a, b] of ratios2) {
        const r = evalMix([{ id: P[i], drops: a }, { id: P[j], drops: b }]);
        if (!best || r.score < best.score) best = r;
      }
      pairs.push(best!);
      if (++n % 200 === 0) progress?.(opts.maxPaints === 3 ? (n / total) * 0.5 : n / total);
    }
  }
  pairs.sort((a, b) => a.score - b.score);

  let triples: MixResult[] = [];
  if (opts.maxPaints === 3) {
    const D3 = Math.min(D, 5);
    const seeds = pairs.slice(0, 14);
    seeds.forEach((pr, si) => {
      for (const k of P) {
        if (pr.items.some((it) => it.id === k)) continue;
        let best: MixResult | null = null;
        for (let a = 1; a <= D3; a++) for (let b = 1; b <= D3; b++) for (let c = 1; c <= D3; c++) {
          if (gcd(gcd(a, b), c) !== 1) continue;
          const r = evalMix([{ id: pr.items[0].id, drops: a }, { id: pr.items[1].id, drops: b }, { id: k, drops: c }]);
          if (!best || r.score < best.score) best = r;
        }
        if (best) triples.push(best);
      }
      progress?.(0.5 + ((si + 1) / seeds.length) * 0.5);
    });
    triples.sort((a, b) => a.score - b.score);
  }

  // Merge, dedupe by paint set, keep the best variant of each set.
  const seen = new Set<string>();
  const mixes: MixResult[] = [];
  for (const r of [...pairs.slice(0, 60), ...triples.slice(0, 60)].sort((a, b) => a.score - b.score)) {
    const key = r.items.map((i) => i.id).sort().join('|');
    if (seen.has(key)) continue;
    // drop a triple that is no better than one of its own pairs
    seen.add(key);
    mixes.push(r);
    if (mixes.length >= 20) break;
  }
  progress?.(1);
  return { singles: singleRes, mixes };
}

/** Shade / highlight variants of a recipe: add drops of a dark or light paint. */
export function variants(items: { h: string; drops: number }[], dark: string, light: string) {
  const total = items.reduce((s, i) => s + i.drops, 0);
  const step = Math.max(1, Math.round(total / 3));
  return {
    shade: [1, 2].map((k) => ({ add: step * k, ...mixLab([...items, { h: dark, drops: step * k }]) })),
    light: [1, 2, 3].map((k) => ({ add: step * k, ...mixLab([...items, { h: light, drops: step * k }]) })),
  };
}
