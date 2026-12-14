import { useEffect, useMemo, useState } from 'preact/hooks';
import { Library, Wand2, ShoppingCart, Heart, RefreshCw, Info } from 'lucide-preact';
import { TopBar, Swatch, PaintPickerSheet, BrandChips, HazardBadge, Empty } from '../ui';
import { nav, useRoute } from '../router';
import { allPaints, paint, labOf, brandName, type Paint } from '../lib/paints';
import { addShopping, getState, setOwn, toast, useStore } from '../lib/store';
import { deltaE2000, hexToLab, hueName, inkOn, isHex, labChroma, labHue, labToRgb, lchToLab, rgbToHex, type Lab } from '../lib/color';
import { mixLab } from '../lib/mixer';
import { runCoverage } from '../lib/matchClient';
import type { CoverageResult } from '../lib/coverage';

const MIXABLE = new Set(['opaque', 'air']);
let LAST_HEX = '#3E7CB1';
let COV_CACHE: { key: string; res: CoverageResult } | null = null;
let SUG_BRANDS: string[] = [];

const isMine = (id: string) => { const s = getState().owned[id]?.s; return s === 'owned' || s === 'low'; };
const hueDist = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

function usePalette() {
  const owned = useStore((s) => s.owned);
  const avoid = useStore((s) => s.settings.avoidToxic);
  return useMemo(() => {
    const all = allPaints().list.filter((p) => MIXABLE.has(p.t) && !p.x && !(avoid && p.z));
    const mine = all.filter((p) => isMine(p.id));
    return { all, mine, src: mine.length >= 3 ? mine : all, usingMine: mine.length >= 3 };
  }, [owned, avoid]);
}

export function AtelierScreen() {
  const { query } = useRoute();
  const qhex = query.get('hex');
  const [hex, setHex] = useState(qhex && isHex(qhex) ? '#' + qhex.toUpperCase() : LAST_HEX);
  const [hexIn, setHexIn] = useState(hex);
  const [picking, setPicking] = useState(false);
  const set = (h: string) => { LAST_HEX = h; setHex(h); setHexIn(h); };
  const pal = usePalette();
  const T = hexToLab(hex);

  const nearest = useMemo(() => {
    let best: { p: Paint; de: number } | null = null;
    for (const p of pal.src) { const de = deltaE2000(T, labOf(p)); if (!best || de < best.de) best = { p, de }; }
    return best;
  }, [hex, pal]);

  return (
    <>
      <TopBar title="Atelier de mélange" />
      <main class="content">
        <div class="page">
          <div class="picked">
            <label style="position:relative;flex:none">
              <Swatch hex={hex} size="lg" />
              <input type="color" value={hex} onInput={(e) => set((e.target as HTMLInputElement).value.toUpperCase())} style="position:absolute;inset:0;opacity:0;width:100%;height:100%" aria-label="Choisir une couleur" />
            </label>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600;text-transform:capitalize">{hueName(T)}</div>
              <div class="gap2"><input class="input mono" style="min-height:34px;max-width:130px" value={hexIn} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setHexIn(v); if (isHex(v)) set('#' + v.replace('#', '').toUpperCase()); }} />
                <button class="icon-btn" aria-label="Depuis la bibliothèque" onClick={() => setPicking(true)}><Library size={18} /></button></div>
              <div class="label">L {T[0].toFixed(0)} · C {labChroma(T).toFixed(0)} · h {labHue(T).toFixed(0)}°</div>
            </div>
          </div>
          {nearest ? (
            <div class="gap2 mt2" style="font-size:13px">
              <span class="secondary">Plus proche {pal.usingMine ? 'chez toi' : 'au catalogue'} :</span>
              <span class="swatch sm" style={{ background: nearest.p.h }} /><b style="font-weight:500">{nearest.p.n}</b>
              <span class="badge tone-info">ΔE {nearest.de.toFixed(1)}</span>
              <span class="spacer" />
              <button class="btn btn-sm" onClick={() => nav('match/' + hex.slice(1))}><Wand2 size={14} />Recette</button>
            </div>
          ) : null}
          {!pal.usingMine ? <div class="panel panel-body mt3 secondary" style="font-size:13px"><Info size={14} style="vertical-align:-2px" /> Coche au moins 3 peintures dans la bibliothèque : l’atelier travaillera avec <b>ta</b> collection. En attendant il pioche dans tout le catalogue.</div> : null}

          <Wheel hex={hex} onPick={set} pal={pal} />
          <MixIdeas hex={hex} pal={pal} />
          <Harmonies hex={hex} pal={pal} onPick={set} />
          <Coverage pal={pal} onPick={set} />
        </div>
      </main>
      {picking ? <PaintPickerSheet title="Partir d’une peinture" ownedFirst onClose={() => setPicking(false)} onPick={(p) => { set(p.h); setPicking(false); }} /> : null}
    </>
  );
}

// ── Colour wheel: Lab hue as angle, chroma as radius ─────────────────────────
const R = 150, CX = 170, CY = 170, CMAX = 85;
const pos = (l: Lab) => {
  const C = Math.min(CMAX, labChroma(l)), h = (labHue(l) * Math.PI) / 180;
  return { x: CX + (C / CMAX) * R * Math.cos(h), y: CY - (C / CMAX) * R * Math.sin(h) };
};
let WHEEL_BAND: 'all' | 'dark' | 'mid' | 'light' = 'all';

function Wheel({ hex, onPick, pal }: { hex: string; onPick: (h: string) => void; pal: ReturnType<typeof usePalette> }) {
  const [band, setBand] = useState(WHEEL_BAND);
  const T = hexToLab(hex);
  const ring = useMemo(() => Array.from({ length: 72 }, (_, i) => {
    const h = i * 5;
    const { rgb } = labToRgb(lchToLab(65, 45, h));
    const a0 = ((h - 2.6) * Math.PI) / 180, a1 = ((h + 2.6) * Math.PI) / 180;
    const r0 = R + 6, r1 = R + 16;
    const pt = (r: number, a: number) => `${CX + r * Math.cos(a)},${CY - r * Math.sin(a)}`;
    return <path key={i} d={`M${pt(r0, a0)} L${pt(r1, a0)} L${pt(r1, a1)} L${pt(r0, a1)} Z`} fill={rgbToHex(rgb)} />;
  }), []);
  const inBand = (L: number) => band === 'all' || (band === 'dark' ? L < 40 : band === 'mid' ? L >= 40 && L < 70 : L >= 70);
  const dots = pal.src.filter((p) => inBand(labOf(p)[0]));
  const tp = pos(T);
  const comp = pos([T[0], -T[1], -T[2]]);
  return (
    <div class="section mt4">
      <div class="label">Roue chromatique · {pal.usingMine ? `ta collection (${pal.mine.length})` : 'catalogue'}</div>
      <div class="panel" style="padding:8px 0">
        <svg viewBox="0 0 340 340" style="width:100%;max-width:420px;display:block;margin:0 auto" role="img" aria-label="Roue chromatique">
          {ring}
          {[0.33, 0.66, 1].map((k) => <circle key={k} cx={CX} cy={CY} r={R * k} fill="none" stroke="rgb(var(--border-hairline))" />)}
          <line x1={CX - R} y1={CY} x2={CX + R} y2={CY} stroke="rgb(var(--border-hairline))" />
          <line x1={CX} y1={CY - R} x2={CX} y2={CY + R} stroke="rgb(var(--border-hairline))" />
          {dots.map((p) => {
            const q = pos(labOf(p));
            return <circle key={p.id} cx={q.x} cy={q.y} r={pal.usingMine ? 5 : 2.6} fill={p.h} stroke="rgb(var(--surface-canvas))" stroke-width="1" onClick={() => onPick(p.h)} />;
          })}
          <line x1={tp.x} y1={tp.y} x2={comp.x} y2={comp.y} stroke="rgb(var(--text-muted))" stroke-dasharray="3 3" />
          <circle cx={comp.x} cy={comp.y} r="6" fill="none" stroke="rgb(var(--text-secondary))" stroke-width="1.5" />
          <circle cx={tp.x} cy={tp.y} r="11" fill={hex} stroke="rgb(var(--accent))" stroke-width="3" />
        </svg>
        <div class="gap2" style="padding:0 12px;justify-content:space-between">
          <span class="label">Centre = gris · bord = saturé · ○ = complémentaire</span>
        </div>
      </div>
      <div class="seg mt2">
        {([['all', 'Toutes'], ['dark', 'Foncées'], ['mid', 'Moyennes'], ['light', 'Claires']] as const).map(([k, l]) => (
          <button key={k} class={band === k ? 'on' : ''} onClick={() => { WHEEL_BAND = k; setBand(k); }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

// ── Mixing ideas: how to make the colour interesting ────────────────────────
type Idea = { title: string; why: string; mod: Paint; steps: { a: number; b: number; hex: string }[] };

function MixIdeas({ hex, pal }: { hex: string; pal: ReturnType<typeof usePalette> }) {
  const ideas = useMemo(() => {
    const T = hexToLab(hex);
    const h = labHue(T), C = labChroma(T), L = T[0];
    const src = pal.src;
    const pick = (score: (p: Paint, l: Lab) => number | null) => {
      let best: Paint | null = null, bs = Infinity;
      for (const p of src) { const l = labOf(p); const s = score(p, l); if (s !== null && s < bs) { bs = s; best = p; } }
      return best;
    };
    const steps = (mod: Paint, ratios: [number, number][]) => ratios.map(([a, b]) => ({ a, b, hex: mixLab([{ h: hex, drops: a }, { h: mod.h, drops: b }]).hex }));
    const out: Idea[] = [];
    const white = pick((_, l) => (l[0] > 85 ? 100 - l[0] + labChroma(l) : null));
    const warmLight = pick((_, l) => (l[0] > 78 && labChroma(l) > 12 && labHue(l) > 60 && labHue(l) < 110 ? hueDist(labHue(l), 90) + (95 - l[0]) : null));
    const compDark = pick((_, l) => (l[0] < Math.max(45, L - 10) && labChroma(l) > 8 ? hueDist(labHue(l), (h + 180) % 360) + l[0] * 0.3 : null));
    const coolDark = pick((_, l) => (l[0] < 35 && labHue(l) > 270 && labHue(l) < 335 ? l[0] + hueDist(labHue(l), 300) * 0.3 : null));
    const grey = pick((_, l) => (labChroma(l) < 7 ? Math.abs(l[0] - L) : null));
    const vivid = pick((_, l) => (hueDist(labHue(l), h) < 25 && labChroma(l) > C + 8 ? -labChroma(l) : null));
    const warm = pick((_, l) => (labChroma(l) > 30 && hueDist(labHue(l), 75) < 25 ? hueDist(labHue(l), 75) : null));
    const cool = pick((_, l) => (labChroma(l) > 25 && hueDist(labHue(l), 285) < 30 ? hueDist(labHue(l), 285) : null));

    if (white) out.push({ title: 'Lumières', why: 'Éclaircir vers le blanc : simple, mais désature vite.', mod: white, steps: steps(white, [[3, 1], [1, 1], [1, 3]]) });
    if (warmLight && warmLight.id !== white?.id) out.push({ title: 'Lumières chaudes', why: 'Un ivoire ou jaune pâle éclaircit sans effet « craie ».', mod: warmLight, steps: steps(warmLight, [[3, 1], [1, 1], [1, 3]]) });
    if (compDark) out.push({ title: 'Ombres colorées', why: 'La complémentaire foncée ombre en gardant de la profondeur (mieux que le noir).', mod: compDark, steps: steps(compDark, [[4, 1], [2, 1], [1, 1]]) });
    if (coolDark && coolDark.id !== compDark?.id) out.push({ title: 'Ombres froides', why: 'Un bleu-violet sombre : ombres d’ambiance, nocturnes.', mod: coolDark, steps: steps(coolDark, [[4, 1], [2, 1], [1, 1]]) });
    if (C > 15 && grey) out.push({ title: 'Ton cassé', why: 'Un gris de même valeur casse la saturation sans changer la clarté.', mod: grey, steps: steps(grey, [[4, 1], [2, 1], [1, 1]]) });
    if (vivid) out.push({ title: 'Intensifier', why: 'Une peinture plus saturée de même teinte, en glacis ou en mélange.', mod: vivid, steps: steps(vivid, [[3, 1], [1, 1], [1, 3]]) });
    if (warm && hueDist(h, 75) > 30) out.push({ title: 'Réchauffer', why: 'Pousse vers l’ocre / orangé : lumière de soleil, peau, bois.', mod: warm, steps: steps(warm, [[6, 1], [3, 1], [2, 1]]) });
    if (cool && hueDist(h, 285) > 30) out.push({ title: 'Refroidir', why: 'Pousse vers le bleu : métal, ombre, lumière de lune.', mod: cool, steps: steps(cool, [[6, 1], [3, 1], [2, 1]]) });
    return out;
  }, [hex, pal]);

  return (
    <div class="section mt4">
      <div class="label">Pistes de mélange</div>
      {ideas.map((it) => (
        <div key={it.title} class="panel" style="margin-bottom:8px">
          <div class="panel-body" style="padding-bottom:8px">
            <div class="gap2"><b style="flex:1">{it.title}</b><span class="swatch sm" style={{ background: it.mod.h }} /><span style="font-size:13px">{it.mod.n}</span>
              {!isMine(it.mod.id) ? <span class="badge tone-info">à acheter</span> : null}</div>
            <div class="secondary" style="font-size:12px;margin-top:2px">{it.why}</div>
          </div>
          <div class="harmony" style={{ gridTemplateColumns: `1fr repeat(${it.steps.length}, 1fr)` }}>
            <button style={{ background: hex, color: inkOn(hex), fontSize: '10px', fontFamily: 'var(--font-mono)' }}>base</button>
            {it.steps.map((s) => (
              <button key={s.a + ':' + s.b} style={{ background: s.hex, color: inkOn(s.hex), fontSize: '10px', fontFamily: 'var(--font-mono)' }} onClick={() => nav('match/' + s.hex.slice(1))}>{s.a}:{s.b}</button>
            ))}
          </div>
        </div>
      ))}
      <div class="label" style="text-transform:none;letter-spacing:0">Ratios = gouttes de ta couleur : gouttes du modificateur. Touche une case pour la recette exacte.</div>
    </div>
  );
}

// ── Harmonies, each colour mapped to the nearest paint ──────────────────────
function Harmonies({ hex, pal, onPick }: { hex: string; pal: ReturnType<typeof usePalette>; onPick: (h: string) => void }) {
  const T = hexToLab(hex);
  const L = T[0], C = Math.max(20, labChroma(T)), h = labHue(T);
  const at = (dh: number) => {
    const { rgb } = labToRgb(lchToLab(L, C, (h + dh + 360) % 360));
    return rgbToHex(rgb);
  };
  const sets: [string, string[]][] = [
    ['Complémentaire', [hex, at(180)]],
    ['Complémentaires adjacentes', [hex, at(150), at(210)]],
    ['Triade', [hex, at(120), at(240)]],
    ['Analogue', [at(-30), hex, at(30)]],
  ];
  const near = (c: string) => {
    const l = hexToLab(c);
    let best: Paint | null = null, bd = Infinity;
    for (const p of pal.src) { const d = deltaE2000(l, labOf(p)); if (d < bd) { bd = d; best = p; } }
    return best ? { p: best, de: bd } : null;
  };
  return (
    <div class="section mt4">
      <div class="label">Harmonies — pour un schéma sans référence</div>
      {sets.map(([name, cols]) => (
        <div key={name} style="margin-bottom:10px">
          <div class="secondary" style="font-size:12px;margin-bottom:4px">{name}</div>
          <div class="harmony" style={{ gridTemplateColumns: `repeat(${cols.length}, 1fr)` }}>
            {cols.map((c, i) => {
              const n = near(c);
              return (
                <button key={i} style={{ background: c, height: 'auto', padding: 0, display: 'flex', flexDirection: 'column', textAlign: 'left' }} onClick={() => onPick(c)}>
                  <span style={{ height: '30px' }} />
                  {n ? <span style={{ background: 'rgb(var(--surface-panel))', color: 'rgb(var(--text-secondary))', fontSize: '11px', padding: '3px 5px', display: 'flex', gap: '4px', alignItems: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    <i style={{ width: '9px', height: '9px', background: n.p.h, flex: 'none' }} />{n.p.n}
                  </span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Coverage + what to buy next ────────────────────────────────────────────
function Coverage({ pal, onPick }: { pal: ReturnType<typeof usePalette>; onPick: (h: string) => void }) {
  const [brands, setBrands] = useState<string[]>(SUG_BRANDS);
  const [res, setRes] = useState<CoverageResult | null>(null);
  const [prog, setProg] = useState(0);
  const [nonce, setNonce] = useState(0);
  const owned = pal.mine;
  const key = owned.map((p) => p.id + p.h).sort().join() + '|' + brands.join() + '|' + nonce;

  useEffect(() => {
    if (COV_CACHE?.key === key) { setRes(COV_CACHE.res); return; }
    setRes(null); setProg(0);
    let alive = true;
    const cands = pal.all.filter((p) => p.t === 'opaque' && !isMine(p.id) && (!brands.length || brands.includes(p.b))).map((p) => ({ id: p.id, h: p.h }));
    runCoverage(owned.map((p) => ({ id: p.id, h: p.h })), cands, (p) => alive && setProg(p))
      .then((r) => { if (!alive) return; COV_CACHE = { key, res: r }; setRes(r); })
      .catch((e) => toast('Erreur : ' + e.message));
    return () => { alive = false; };
  }, [key]);

  return (
    <div class="section mt4">
      <div class="label">Couverture de ta collection</div>
      {!owned.length ? (
        <div class="panel"><Empty icon={Library} title="Collection vide" text="Coche tes peintures dans la bibliothèque pour voir ce que tu peux obtenir en mélangeant, et ce qui te manque." >
          <button class="btn" onClick={() => nav('lib')}>Bibliothèque</button></Empty></div>
      ) : !res ? (
        <div class="panel panel-body"><div class="label">Calcul des mélanges possibles… {Math.round(prog * 100)} %</div><div class="progress mt2"><i style={{ width: prog * 100 + '%' }} /></div></div>
      ) : (
        <>
          <div class="panel panel-body">
            <div class="gap2"><span class="mono" style="font-size:28px;font-weight:600">{Math.round(res.coverage * 100)}%</span>
              <span class="secondary" style="font-size:13px;flex:1">des {res.targets.length} teintes de référence atteignables avec {owned.length} peintures (seules ou à 2, ΔE ≤ 7).</span></div>
            <div style="display:flex;gap:2px;height:44px;align-items:flex-end;margin-top:12px">
              {res.sectors.map((s) => {
                const { rgb } = labToRgb(lchToLab(62, 45, s.h));
                const k = s.total ? s.covered / s.total : 0;
                return <div key={s.h} title={`${hueName(lchToLab(60, 45, s.h))} ${s.covered}/${s.total}`} style={{ flex: 1, height: Math.max(4, k * 44) + 'px', background: rgbToHex(rgb), opacity: 0.35 + 0.65 * k }} />;
              })}
            </div>
            <div class="label mt2">Couverture par famille de teinte</div>
            <div class="mt3" style="display:flex;flex-wrap:wrap;gap:3px">
              {res.targets.filter((t) => !t.covered).slice(0, 60).map((t) => (
                <button key={t.hex} onClick={() => onPick(t.hex)} title={t.hex} style={{ width: '18px', height: '18px', border: '1px dashed rgb(var(--border-strong))', background: t.hex, opacity: 0.85, padding: 0 }} />
              ))}
            </div>
            <div class="label mt2">Teintes hors de portée (touche pour les explorer)</div>
          </div>

          <div class="section mt4">
            <div class="label">Ce qui te manque <button class="icon-btn" style="width:28px;height:28px" aria-label="Recalculer" onClick={() => setNonce((n) => n + 1)}><RefreshCw size={14} /></button></div>
            <BrandChips value={brands} onChange={(v) => { SUG_BRANDS = v; setBrands(v); }} />
            <div class="panel rows mt2">
              {res.suggestions.map((s, i) => {
                const p = paint(s.id);
                if (!p) return null;
                const names = [...new Set(s.unlocked.map((h) => hueName(hexToLab(h))))].slice(0, 3);
                return (
                  <div key={s.id} class="row" style="align-items:flex-start;padding-top:10px;padding-bottom:10px">
                    <span class="mono muted" style="width:14px;padding-top:8px">{i + 1}</span>
                    <Swatch hex={p.h} own={getState().owned[p.id]?.s} />
                    <div class="main">
                      <div class="name" style="white-space:normal">{p.n}{p.z ? <HazardBadge z={p.z} /> : null}</div>
                      <div class="sub">{brandName(p.b)} · {p.l}</div>
                      <div class="secondary" style="font-size:12px;margin-top:2px">Débloque <b class="accent">{s.gain}</b> teinte{s.gain > 1 ? 's' : ''} : {names.join(', ')}</div>
                      <div style="display:flex;gap:2px;margin-top:6px;flex-wrap:wrap">{s.unlocked.slice(0, 18).map((h) => <i key={h} style={{ width: '12px', height: '12px', background: h }} />)}</div>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:4px">
                      <button class="icon-btn" aria-label="Envie" onClick={() => { setOwn(p.id, 'wish'); toast(p.z ? `⚠ ${p.n} : pigment toxique — ajoutée aux envies` : `${p.n} ajoutée aux envies`); }}><Heart size={18} /></button>
                      <button class="icon-btn" aria-label="Courses" onClick={() => { addShopping(`${p.n} (${brandName(p.b)})`, p.id); toast('Ajoutée aux courses'); }}><ShoppingCart size={18} /></button>
                    </div>
                  </div>
                );
              })}
              {!res.suggestions.length ? <Empty title="Rien à ajouter" text="Aucune peinture de ces marques n’étend ta couverture." /> : null}
            </div>
            <p class="label mt2" style="text-transform:none;letter-spacing:0">Classement glouton : chaque ligne compte ce qu’elle ajoute en plus des précédentes. Mélanges simulés (Kubelka-Munk), opaques uniquement.</p>
          </div>
        </>
      )}
    </div>
  );
}
