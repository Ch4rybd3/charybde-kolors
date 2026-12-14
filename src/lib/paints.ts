import raw from '../data/paints.json';
import { hexToLab, type Lab } from './color';
import { getState, type Hazard, type PaintType } from './store';

export interface Paint {
  id: string; b: string; l: string; n: string; h: string; t: PaintType; c?: string;
  x?: 1;   // discontinued
  a?: 1;   // approximate hex (estimated, not from a swatch)
  z?: Hazard;  // hazardous pigment (catalogue or manual flag)
  custom?: boolean; calibrated?: boolean;
}
export interface PaintSet { id: string; b: string; n: string; ref: string; l: string; p: string[] }

const data = raw as unknown as { brands: Record<string, string>; paints: Paint[]; sets: PaintSet[] };
export const SETS: PaintSet[] = data.sets;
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
  const key = JSON.stringify([st.custom.length, st.custom.map((c) => c.id + c.h).join(), st.overrides, st.toxic]);
  if (cache && cache.key === key) return cache;
  const withTox = (p: Paint): Paint => {
    const t = st.toxic[p.id];
    if (!t) return p;
    return { ...p, z: t === 'none' ? undefined : t };
  };
  const list: Paint[] = data.paints.map((p) =>
    withTox(st.overrides[p.id] ? { ...p, h: st.overrides[p.id], calibrated: true, a: undefined } : p));
  for (const c of st.custom) list.push(withTox({ ...c, custom: true }));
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

export const HAZARD: Record<Hazard, { short: string; label: string; note: string; level: 'high' | 'mid' }> = {
  cd: { short: 'Cd', label: 'Cadmium', level: 'high', note: 'Toxique par inhalation et ingestion. Jamais à l’aérographe, pas de pinceau à la bouche, mains lavées, eau de rinçage à ne pas jeter à l’évier.' },
  pb: { short: 'Pb', label: 'Plomb', level: 'high', note: 'Toxique cumulatif. À éviter, surtout en présence d’enfants ou en cas de grossesse.' },
  hg: { short: 'Hg', label: 'Mercure', level: 'high', note: 'Toxique. À éviter.' },
  co: { short: 'Co', label: 'Cobalt', level: 'mid', note: 'Sensibilisant (allergies, asthme). Ne pas pulvériser, éviter le contact prolongé avec la peau.' },
  ni: { short: 'Ni', label: 'Nickel', level: 'mid', note: 'Allergène cutané courant. Éviter le contact prolongé, ne pas pulvériser.' },
  mn: { short: 'Mn', label: 'Manganèse', level: 'mid', note: 'Nocif par inhalation. Ne pas pulvériser.' },
  cr: { short: 'Cr', label: 'Chrome', level: 'mid', note: 'L’oxyde de chrome est peu toxique, mais la poussière ne doit pas être inhalée : pas d’aérographe ni de ponçage.' },
  x: { short: '!', label: 'Marquée toxique', level: 'mid', note: 'Signalée comme toxique par toi.' },
};
export const setOf = (id: string) => SETS.find((s) => s.id === id);
export const setsWith = (paintId: string) => SETS.filter((s) => s.p.includes(paintId));
