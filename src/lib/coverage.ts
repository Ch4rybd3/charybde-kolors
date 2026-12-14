// Collection coverage: which colours can I reach by mixing what I own,
// and which paint would unlock the most missing colours?
import { deltaE2000, hexToLab, labToRgb, lchToLab, rgbToHex, type Lab } from './color';
import { mixLab } from './mixer';

export interface CovPaint { id: string; h: string }
export interface Target { hex: string; lab: Lab; L: number; C: number; h: number }
export interface Suggestion { id: string; gain: number; unlocked: string[] }
export interface CoverageResult {
  targets: { hex: string; L: number; C: number; h: number; covered: boolean; via?: string }[];
  coverage: number;
  suggestions: Suggestion[];
  sectors: { h: number; covered: number; total: number }[];
}

export const THRESHOLD = 7; // ΔE2000 "credibly reachable"

export function buildTargets(): Target[] {
  const out: Target[] = [];
  for (const L of [25, 40, 55, 70, 85]) for (const C of [20, 40, 60]) for (let h = 0; h < 360; h += 15) {
    const lab = lchToLab(L, C, h);
    const { rgb, inGamut } = labToRgb(lab);
    if (!inGamut) continue;
    out.push({ hex: rgbToHex(rgb), lab, L, C, h });
  }
  for (const L of [20, 35, 50, 65, 80, 92]) {
    const lab: Lab = [L, 0, 0];
    out.push({ hex: rgbToHex(labToRgb(lab).rgb), lab, L, C: 0, h: 0 });
  }
  return out;
}

const RATIOS: [number, number][] = [[3, 1], [1, 1], [1, 3]];

function reachable(owned: CovPaint[]): { lab: Lab; via: string }[] {
  const pts: { lab: Lab; via: string }[] = owned.map((p) => ({ lab: hexToLab(p.h), via: p.id }));
  for (let i = 0; i < owned.length; i++) for (let j = i + 1; j < owned.length; j++) {
    for (const [a, b] of RATIOS) {
      pts.push({ lab: mixLab([{ h: owned[i].h, drops: a }, { h: owned[j].h, drops: b }]).lab, via: owned[i].id + '+' + owned[j].id });
    }
  }
  return pts;
}

const near = (t: Lab, p: Lab) => Math.abs(t[0] - p[0]) < 13 && Math.abs(t[1] - p[1]) < 25 && Math.abs(t[2] - p[2]) < 25 && deltaE2000(t, p) <= THRESHOLD;

export function computeCoverage(owned: CovPaint[], cands: CovPaint[], progress?: (p: number) => void): CoverageResult {
  const targets = buildTargets();
  const pts = reachable(owned);
  progress?.(0.25);
  const covered: (string | undefined)[] = targets.map((t) => pts.find((p) => near(t.lab, p.lab))?.via);
  const uncoveredIdx = targets.map((_, i) => i).filter((i) => !covered[i]);

  // Candidate pre-filter: paints close to an uncovered target, plus the most
  // saturated paint of each hue sector (mixing partners extend the gamut).
  const cl = cands.map((c) => ({ c, lab: hexToLab(c.h) }));
  const pool = new Set<string>();
  for (const i of uncoveredIdx) {
    const t = targets[i].lab;
    cl.map((x) => ({ id: x.c.id, d: (x.lab[0] - t[0]) ** 2 + (x.lab[1] - t[1]) ** 2 + (x.lab[2] - t[2]) ** 2 }))
      .sort((a, b) => a.d - b.d).slice(0, 3).forEach((x) => pool.add(x.id));
  }
  const bySector = new Map<number, { id: string; C: number }[]>();
  for (const x of cl) {
    const C = Math.hypot(x.lab[1], x.lab[2]);
    if (C < 25) continue;
    const s = Math.floor(((Math.atan2(x.lab[2], x.lab[1]) * 180) / Math.PI + 360) % 360 / 30);
    const arr = bySector.get(s) || [];
    arr.push({ id: x.c.id, C });
    bySector.set(s, arr);
  }
  for (const arr of bySector.values()) arr.sort((a, b) => b.C - a.C).slice(0, 2).forEach((x) => pool.add(x.id));
  const P = cl.filter((x) => pool.has(x.c.id)).slice(0, 160);

  // What each candidate would unlock on its own
  const sets: { id: string; idx: Set<number> }[] = [];
  P.forEach((x, k) => {
    const cpts: Lab[] = [x.lab];
    for (const o of owned) for (const [a, b] of RATIOS) cpts.push(mixLab([{ h: x.c.h, drops: a }, { h: o.h, drops: b }]).lab);
    const idx = new Set<number>();
    for (const i of uncoveredIdx) if (cpts.some((p) => near(targets[i].lab, p))) idx.add(i);
    if (idx.size) sets.push({ id: x.c.id, idx });
    if (k % 10 === 0) progress?.(0.25 + 0.7 * (k / P.length));
  });

  // Greedy set cover: each pick shows its marginal gain
  const suggestions: Suggestion[] = [];
  const done = new Set<number>();
  for (let n = 0; n < 8; n++) {
    let best: { id: string; idx: number[] } | null = null;
    for (const s of sets) {
      if (suggestions.some((x) => x.id === s.id)) continue;
      const fresh = [...s.idx].filter((i) => !done.has(i));
      if (!best || fresh.length > best.idx.length) best = { id: s.id, idx: fresh };
    }
    if (!best || best.idx.length === 0) break;
    best.idx.forEach((i) => done.add(i));
    suggestions.push({ id: best.id, gain: best.idx.length, unlocked: best.idx.map((i) => targets[i].hex) });
  }

  const sectors = Array.from({ length: 12 }, (_, k) => {
    const inS = targets.map((t, i) => ({ t, i })).filter(({ t }) => t.C > 0 && Math.floor(t.h / 30) === k);
    return { h: k * 30 + 15, total: inS.length, covered: inS.filter(({ i }) => covered[i]).length };
  });
  progress?.(1);
  return {
    targets: targets.map((t, i) => ({ hex: t.hex, L: t.L, C: t.C, h: t.h, covered: !!covered[i], via: covered[i] })),
    coverage: targets.length ? (targets.length - uncoveredIdx.length) / targets.length : 0,
    suggestions,
    sectors,
  };
}
