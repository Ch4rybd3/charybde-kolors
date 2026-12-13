import raw from '../data/paints.json';
import { hexToLab, type Lab } from './color';
import { getState, type PaintType } from './store';

export interface Paint {
  id: string; b: string; l: string; n: string; h: string; t: PaintType; c?: string;
  x?: 1;   // discontinued
  a?: 1;   // approximate hex (estimated, not from a swatch)
  custom?: boolean; calibrated?: boolean;
}

const data = raw as { brands: Record<string, string>; paints: Paint[] };
export const BRANDS: Record<string, string> = { ...data.brands, custom: 'Perso' };
export const BRAND_ORDER = ['citadel', 'armypainter', 'ak', 'vallejo', 'golden', 'kimera', 'kaleido', 'proacryl', 'scale75', 'gsw', 'reaper', 'p3', 'turbodork', 'custom'];

export const TYPE_LABEL: Record<PaintType, string> = {
  opaque: 'Opaque', air: 'Air', metallic: 'Métal', wash: 'Lavis', contrast: 'Contrast', ink: 'Encre',
  technical: 'Technique', fluo: 'Fluo', primer: 'Sous-couche', spray: 'Bombe',
};
export const TYPE_ORDER: PaintType[] = ['opaque', 'air', 'contrast', 'wash', 'ink', 'metallic', 'fluo', 'technical', 'primer', 'spray'];

let cache: { key: string; list: Paint[]; byId: Map<string, Paint> } | null = null;
const labCache = new Map<string, Lab>();

export function allPaints(): { list: Paint[]; byId: Map<string, Paint> } {
  const st = getState();
  const key = JSON.stringify([st.custom.length, st.custom.map((c) => c.id + c.h).join(), st.overrides]);
  if (cache && cache.key === key) return cache;
  const list: Paint[] = data.paints.map((p) =>
    st.overrides[p.id] ? { ...p, h: st.overrides[p.id], calibrated: true, a: undefined } : p);
  for (const c of st.custom) list.push({ ...c, custom: true });
  cache = { key, list, byId: new Map(list.map((p) => [p.id, p])) };
  return cache;
}

export function paint(id: string) { return allPaints().byId.get(id); }
export function labOf(p: Paint): Lab {
  let l = labCache.get(p.h);
  if (!l) { l = hexToLab(p.h); labCache.set(p.h, l); }
  return l;
}
export const brandName = (b: string) => BRANDS[b] || b;
export const paintLabel = (p: Paint) => `${p.n}`;
export const paintSub = (p: Paint) => [brandName(p.b), p.l, p.c].filter(Boolean).join(' · ');
