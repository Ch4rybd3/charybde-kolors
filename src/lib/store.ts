import { useEffect, useState } from 'preact/hooks';

export type Own = 'owned' | 'low' | 'wish';
export type Hazard = 'cd' | 'co' | 'ni' | 'mn' | 'cr' | 'pb' | 'hg' | 'x';
export type PaintType = 'opaque' | 'air' | 'metallic' | 'wash' | 'contrast' | 'ink' | 'technical' | 'fluo' | 'primer' | 'spray';

export interface CustomPaint { id: string; b: string; l: string; n: string; h: string; t: PaintType; c?: string }
export interface RecipeItem { id: string; drops: number }
export interface Recipe {
  id: string; name: string; target: string; hex: string; de: number; items: RecipeItem[];
  projectId?: string; zone?: string; note?: string; created: number;
}
export const STAGES = ['Impression', 'Nettoyage', 'Cure UV', 'Ébavurage', 'Sous-couche', 'Peinture', 'Vernis', 'Soclage', 'Terminé'] as const;
export interface Project {
  id: string; name: string; kind: string; stage: number; notes: string; photos: string[];
  created: number; updated: number; stageLog: { stage: number; at: number }[];
}
export interface Resin { id: string; brand: string; name: string; color: string; total: number; left: number; price?: number; opened?: string; notes?: string }
export interface Profile {
  id: string; printer: string; resinId: string; layer: number; exposure: number; bottomExposure: number;
  bottomLayers: number; lift: number; offDelay?: number; notes?: string;
}
export interface Print {
  id: string; date: string; name: string; resinId?: string; profileId?: string; projectId?: string; ml: number;
  minutes: number; ok: boolean; cause?: string; temp?: number; notes?: string;
}
export interface ShopItem { id: string; label: string; paintId?: string; done: boolean; created: number }
export interface Timer { id: string; label: string; endsAt: number; total: number }
export interface Settings {
  theme: 'dark' | 'light';
  brands: string[];          // brands used by the matcher; empty = all
  types: PaintType[];        // types allowed in mixes
  source: 'owned' | 'all';
  maxPaints: 1 | 2 | 3;
  maxDrops: number;
  hideDiscontinued: boolean;
  avoidToxic: boolean;       // keep hazardous pigments out of mixes & suggestions
}
export interface State {
  v: 1;
  owned: Record<string, { s: Own; note?: string }>;
  custom: CustomPaint[];
  overrides: Record<string, string>;
  toxic: Record<string, Hazard | 'none'>;   // manual hazard flags (override catalogue)
  recipes: Recipe[];
  projects: Project[];
  resins: Resin[];
  profiles: Profile[];
  prints: Print[];
  shopping: ShopItem[];
  timers: Timer[];
  settings: Settings;
}

const KEY = 'charybde-kolors:v1';
const initial = (): State => ({
  v: 1, owned: {}, custom: [], overrides: {}, toxic: {}, recipes: [], projects: [], resins: [], profiles: [], prints: [],
  shopping: [], timers: [],
  settings: { theme: 'dark', brands: [], types: ['opaque'], source: 'owned', maxPaints: 3, maxDrops: 6, hideDiscontinued: true, avoidToxic: false },
});

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const base = initial();
      return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } };
    }
  } catch { /* storage unavailable */ }
  return initial();
}

let state: State = load();
const subs = new Set<() => void>();
let saveT: any;

export function getState() { return state; }
export function setState(fn: (s: State) => State | void) {
  const draft = structuredClone(state);
  const r = fn(draft);
  state = (r as State) || draft;
  subs.forEach((f) => f());
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* full */ } }, 150);
}
export function replaceState(s: State) {
  const base = initial();
  setState(() => ({ ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } }));
}
export function useStore<T>(sel: (s: State) => T): T {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  return sel(state);
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ── Toasts ────────────────────────────────────────────────────────────────
type ToastL = (m: string | null) => void;
const toastSubs = new Set<ToastL>();
let toastT: any;
export function toast(msg: string) {
  toastSubs.forEach((f) => f(msg));
  clearTimeout(toastT);
  toastT = setTimeout(() => toastSubs.forEach((f) => f(null)), 2400);
}
export function useToast() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => { toastSubs.add(setM); return () => { toastSubs.delete(setM); }; }, []);
  return m;
}

// ── Shared actions ────────────────────────────────────────────────────────
export function setOwn(id: string, s: Own | null) {
  setState((st) => {
    if (s) st.owned[id] = { ...(st.owned[id] || {}), s };
    else delete st.owned[id];
  });
}
export function addShopping(label: string, paintId?: string) {
  setState((st) => {
    if (paintId && st.shopping.some((x) => x.paintId === paintId && !x.done)) return;
    st.shopping.unshift({ id: uid(), label, paintId, done: false, created: Date.now() });
  });
}
