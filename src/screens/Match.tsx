import { useEffect, useMemo, useState } from 'preact/hooks';
import { SlidersHorizontal, ShoppingCart, Save, Droplet, AlertTriangle, Library } from 'lucide-preact';
import { TopBar, Sheet, Empty, BrandChips, Field, Swatch, HazardBadge, Switch } from '../ui';
import { nav, useRoute } from '../router';
import { allPaints, paint, TYPE_LABEL, TYPE_ORDER, brandName, labOf, type Paint } from '../lib/paints';
import { addShopping, getState, setState, toast, uid, useStore, type PaintType } from '../lib/store';
import { verdict, inkOn, hexToLab } from '../lib/color';
import { runSearch } from '../lib/matchClient';
import { variants, type MixResult } from '../lib/mixer';

const isOwned = (id: string) => { const s = getState().owned[id]?.s; return s === 'owned' || s === 'low'; };

export function MatchScreen() {
  const { parts, query } = useRoute();
  const target = '#' + (parts[1] || '808080').toUpperCase();
  const zone = query.get('zone') || '';
  const settings = useStore((s) => s.settings);
  const owned = useStore((s) => s.owned);
  const [filters, setFilters] = useState(false);
  const [progress, setProgress] = useState(0);
  const [res, setRes] = useState<{ singles: MixResult[]; mixes: MixResult[] } | null>(null);
  const [open, setOpen] = useState<MixResult | null>(null);

  const sKey = JSON.stringify(settings);
  const oKey = Object.entries(owned).filter(([, o]) => o.s !== 'wish').map(([k]) => k).sort().join('|');
  const cands = useMemo(() => {
    const { list } = allPaints();
    return list.filter((p) =>
      (settings.brands.length === 0 || settings.brands.includes(p.b)) &&
      settings.types.includes(p.t) &&
      !(settings.hideDiscontinued && p.x) &&
      !(settings.avoidToxic && p.z) &&
      (settings.source === 'all' || isOwned(p.id)));
  }, [sKey, oKey]);

  const ownedCount = useMemo(() => Object.values(owned).filter((o) => o.s !== 'wish').length, [owned]);

  useEffect(() => {
    setRes(null); setProgress(0);
    if (!cands.length) return;
    const missing = cands.filter((c) => !isOwned(c.id)).map((c) => c.id);
    let alive = true;
    runSearch(target, cands.map((c) => ({ id: c.id, h: c.h })), { maxPaints: settings.maxPaints, maxDrops: settings.maxDrops, missing }, (p) => alive && setProgress(p))
      .then((r) => alive && setRes(r)).catch((e) => toast('Erreur de calcul : ' + e.message));
    return () => { alive = false; };
  }, [target, cands]);

  const set = (fn: (s: typeof settings) => void) => setState((st) => { fn(st.settings); });

  return (
    <>
      <TopBar title="Correspondances" backTo="pick">
        <button class={`icon-btn ${filters ? 'on' : ''}`} aria-label="Filtres" onClick={() => setFilters(!filters)}><SlidersHorizontal size={20} /></button>
      </TopBar>
      <main class="content">
        <div class="page">
          <div class="picked">
            <Swatch hex={target} size="lg" />
            <div style="flex:1">
              {zone ? <div style="font-weight:600">{zone}</div> : null}
              <div class="mono" style="font-size:19px;font-weight:600">{target}</div>
              <div class="label">{cands.length} peintures candidates · {settings.source === 'owned' ? 'ma collection' : 'catalogue'}</div>
            </div>
          </div>

          <div class="seg mt3">
            <button class={settings.source === 'owned' ? 'on' : ''} onClick={() => set((s) => { s.source = 'owned'; })}>Ma collection</button>
            <button class={settings.source === 'all' ? 'on' : ''} onClick={() => set((s) => { s.source = 'all'; })}>Tout le catalogue</button>
          </div>

          {filters ? (
            <div class="panel mt3">
              <div class="panel-head"><span class="label">Filtres</span></div>
              <div class="panel-body">
                <div class="label" style="margin-bottom:6px">Marques</div>
                <BrandChips value={settings.brands} onChange={(v) => set((s) => { s.brands = v; })} />
                <div class="label mt3" style="margin-bottom:6px">Types utilisables</div>
                <div class="chips">
                  {TYPE_ORDER.map((t) => (
                    <button key={t} class={`chip ${settings.types.includes(t) ? 'on' : ''}`} onClick={() => set((s) => {
                      s.types = s.types.includes(t) ? s.types.filter((x) => x !== t) : [...s.types, t];
                      if (!s.types.length) s.types = ['opaque'];
                    })}>{TYPE_LABEL[t]}</button>
                  ))}
                </div>
                <div class="mt2"><Switch on={settings.avoidToxic} onChange={(v) => set((s) => { s.avoidToxic = v; })} label="Exclure les pigments toxiques" sub="Cadmium, cobalt, nickel…" /></div>
                <div class="grid2 mt3">
                  <Field label="Peintures max">
                    <div class="seg">{([1, 2, 3] as const).map((n) => <button key={n} class={settings.maxPaints === n ? 'on' : ''} onClick={() => set((s) => { s.maxPaints = n; })}>{n}</button>)}</div>
                  </Field>
                  <Field label="Gouttes max / peinture">
                    <div class="seg">{[4, 6, 8].map((n) => <button key={n} class={settings.maxDrops === n ? 'on' : ''} onClick={() => set((s) => { s.maxDrops = n; })}>{n}</button>)}</div>
                  </Field>
                </div>
              </div>
            </div>
          ) : null}

          {!cands.length ? (
            <div class="panel mt3">
              <Empty icon={Library} title={settings.source === 'owned' && ownedCount === 0 ? 'Ta collection est vide' : 'Aucune peinture ne passe les filtres'}
                text={settings.source === 'owned' && ownedCount === 0 ? 'Coche les peintures que tu possèdes dans la bibliothèque, ou cherche dans tout le catalogue.' : 'Élargis les marques ou les types.'}>
                <div class="btn-row" style="max-width:340px;margin:0 auto">
                  <button class="btn" onClick={() => set((s) => { s.source = 'all'; })}>Tout le catalogue</button>
                  <button class="btn btn-ghost" onClick={() => nav('lib')}>Bibliothèque</button>
                </div>
              </Empty>
            </div>
          ) : !res ? (
            <div class="mt4">
              <div class="label">Calcul des mélanges… {Math.round(progress * 100)} %</div>
              <div class="progress mt2"><i style={{ width: progress * 100 + '%' }} /></div>
            </div>
          ) : (
            <>
              <div class="section mt4">
                <div class="label">Peinture seule</div>
                <div class="panel rows">
                  {res.singles.slice(0, 5).map((r) => <ResultRow key={r.items[0].id} r={r} target={target} onOpen={() => setOpen(r)} />)}
                </div>
              </div>
              {settings.maxPaints > 1 ? (
                <div class="section mt4">
                  <div class="label">Mélanges en gouttes</div>
                  <div class="panel rows">
                    {res.mixes.slice(0, 12).map((r, i) => <ResultRow key={i} r={r} target={target} onOpen={() => setOpen(r)} />)}
                  </div>
                </div>
              ) : null}
              <p class="label mt3" style="text-transform:none;letter-spacing:0">ΔE2000 : &lt; 1 invisible, &lt; 2,5 quasi identique, &lt; 5 très proche. Mélange simulé (Kubelka-Munk spectral) — fais une goutte test, le fini et la lumière changent la teinte perçue.</p>
            </>
          )}
        </div>
      </main>
      {open ? <RecipeSheet r={open} target={target} zone={zone} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ResultRow({ r, target, onOpen }: { r: MixResult; target: string; onOpen: () => void }) {
  const v = verdict(r.de);
  const missing = r.items.filter((i) => !isOwned(i.id)).length;
  return (
    <button class="row" style="align-items:flex-start;padding-top:10px;padding-bottom:10px" onClick={onOpen}>
      <div style="display:flex;flex-direction:column;flex:none">
        <div style={{ width: '40px', height: '20px', background: target, border: '1px solid rgb(var(--border-strong))', borderBottom: 0 }} />
        <div style={{ width: '40px', height: '20px', background: r.hex, border: '1px solid rgb(var(--border-strong))' }} />
      </div>
      <div class="main">
        {r.items.map((it) => {
          const p = paint(it.id)!;
          return (
            <div key={it.id} class="gap2" style="gap:6px">
              {r.items.length > 1 ? <span class="drops" style="min-width:26px">{it.drops}×</span> : null}
              <span class="swatch sm" style={{ background: p.h }} />
              <span class="name" style="font-size:14px;flex:1">{p.n}</span>
            </div>
          );
        })}
        <div class="sub" style="margin-top:2px">{[...new Set(r.items.map((i) => brandName(paint(i.id)!.b)))].join(' + ')}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <span class={`badge tone-${v.tone}`}>ΔE {r.de.toFixed(1)}</span>
        {missing ? <span class="badge tone-info"><ShoppingCart size={10} />{r.items.length > 1 ? missing : ''}</span> : null}
      </div>
    </button>
  );
}

function RecipeSheet({ r, target, zone, onClose }: { r: MixResult; target: string; zone: string; onClose: () => void }) {
  const projects = useStore((s) => s.projects);
  const [name, setName] = useState(zone || '');
  const [projectId, setProjectId] = useState('');
  const v = verdict(r.de);
  const total = r.items.reduce((s, i) => s + i.drops, 0);
  const ps = r.items.map((i) => ({ ...i, p: paint(i.id)! }));
  const missing = ps.filter((x) => !isOwned(x.id));

  // Shade with a dark paint of the same hue family, highlight with an off-white:
  // that is what a painter would reach for, not just the blackest pot.
  const tone = useMemo(() => {
    const pool = allPaints().list.filter((p) => p.t === 'opaque' && !p.x);
    const mine = pool.filter((p) => isOwned(p.id));
    const src = mine.length > 8 ? mine : pool;
    const T = hexToLab(r.hex);
    const want: [number, number, number] = [Math.max(10, T[0] * 0.45), T[1] * 0.7, T[2] * 0.7];
    const darks = src.filter((p) => labOf(p)[0] < Math.max(30, T[0] - 15));
    const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const dark = (darks.length ? darks : src).reduce((best, p) => dist(labOf(p), want) < dist(labOf(best), want) ? p : best);
    const lights = src.filter((p) => labOf(p)[0] > 88);
    const light = (lights.length ? lights : src).reduce((best, p) => (labOf(p)[0] - Math.hypot(labOf(p)[1], labOf(p)[2]) * 0.5) > (labOf(best)[0] - Math.hypot(labOf(best)[1], labOf(best)[2]) * 0.5) ? p : best);
    return { dark, light, v: variants(ps.map((x) => ({ h: x.p.h, drops: x.drops })), dark.h, light.h) };
  }, [r]);

  const save = () => {
    const id = uid();
    setState((s) => {
      s.recipes.unshift({ id, name: name.trim() || target, target, hex: r.hex, de: r.de, items: r.items, projectId: projectId || undefined, zone: zone || undefined, created: Date.now() });
    });
    toast('Recette enregistrée');
    onClose();
  };

  return (
    <Sheet title={ps.length > 1 ? 'Recette en gouttes' : 'Peinture seule'} onClose={onClose}>
      <div class="compare">
        <div style={{ background: target, color: inkOn(target) }}>Cible {target}</div>
        <div style={{ background: r.hex, color: inkOn(r.hex) }}>Résultat {r.hex}</div>
      </div>
      <div class="gap2 mt2"><span class={`badge tone-${v.tone}`}>ΔE {r.de.toFixed(2)}</span><span class="secondary">{v.label}</span>
        <span class="spacer" /><span class="label">ΔL {(hexToLab(r.hex)[0] - hexToLab(target)[0]).toFixed(1)}</span></div>

      {ps.length > 1 ? (
        <div class="dropbar mt3">{ps.map((x) => <div key={x.id} style={{ flex: x.drops, background: x.p.h }} />)}</div>
      ) : null}
      <div class="mt2">
        {ps.map((x) => (
          <div key={x.id} class="recipe-line">
            {ps.length > 1 ? <span class="drops"><Droplet size={12} /> {x.drops}</span> : null}
            <Swatch hex={x.p.h} own={getState().owned[x.id]?.s} />
            <div style="flex:1;min-width:0">
              <div style="font-weight:500">{x.p.n}{x.p.z ? <HazardBadge z={x.p.z} /> : null}{x.p.a ? <span class="badge tone-mid" style="margin-left:6px">hex estimé</span> : null}</div>
              <div class="sub muted" style="font-size:12px">{brandName(x.p.b)} · {x.p.l}{x.p.c ? ' · ' + x.p.c : ''}</div>
            </div>
            {!isOwned(x.id) ? <span class="badge tone-info">à acheter</span> : null}
          </div>
        ))}
      </div>

      {ps.length > 1 ? (
        <div class="panel panel-body mt3 prose" style="font-size:14px">
          <div class="label" style="margin-bottom:4px">Méthode</div>
          1. Agite bien chaque pot. Sur palette humide, dépose {ps.map((x) => `${x.drops} goutte${x.drops > 1 ? 's' : ''} de ${x.p.n}`).join(', puis ')}.<br />
          2. Commence par la couleur majoritaire, ajoute les autres goutte à goutte en mélangeant ({total} gouttes au total ≈ {(total * 0.04).toFixed(2).replace('.', ',')} ml).<br />
          3. Teste sur une chute de plastique ou le socle, laisse sécher : l’acrylique fonce légèrement en séchant.<br />
          4. Trop clair → +1 goutte de la plus foncée. Trop saturé → une pointe de gris neutre.
        </div>
      ) : null}

      <div class="section mt4">
        <div class="label">Ombre & lumière</div>
        <div class="harmony" style="grid-template-columns:repeat(6,1fr)">
          {[...tone.v.shade].reverse().map((s, i) => <button key={'s' + i} style={{ background: s.hex }} title={`+${s.add} ${tone.dark.n}`} />)}
          <button style={{ background: r.hex, outline: '2px solid rgb(var(--accent))', outlineOffset: '-2px' }} />
          {tone.v.light.map((s, i) => <button key={'l' + i} style={{ background: s.hex }} title={`+${s.add} ${tone.light.n}`} />)}
        </div>
        <div class="sub muted mt2" style="font-size:12px">Ombres : + {tone.v.shade.map((s) => s.add).join(' / ')} gouttes de {tone.dark.n} · Lumières : + {tone.v.light.map((s) => s.add).join(' / ')} gouttes de {tone.light.n}</div>
      </div>

      <hr class="rule" />
      <Field label="Nom de la recette"><input class="input" value={name} placeholder="Cape des Ultramarines" onInput={(e) => setName((e.target as HTMLInputElement).value)} /></Field>
      {projects.length ? (
        <div class="field mt3"><span class="label">Projet</span>
          <select class="input" value={projectId} onChange={(e) => setProjectId((e.target as HTMLSelectElement).value)}>
            <option value="">— Aucun —</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      ) : null}
      <div class="btn-row mt3">
        <button class="btn" onClick={save}><Save size={18} />Enregistrer</button>
        {missing.length ? (
          <button class="btn btn-ghost" onClick={() => { missing.forEach((x) => addShopping(`${x.p.n} (${brandName(x.p.b)})`, x.id)); toast(`${missing.length} ajoutée(s) aux courses`); }}>
            <ShoppingCart size={18} />Courses ({missing.length})
          </button>
        ) : null}
      </div>
      {ps.some((x) => x.p.a) ? <div class="gap2 mt3 tone-mid" style="font-size:12px"><AlertTriangle size={14} />Couleur estimée : calibre-la depuis sa fiche pour un résultat fiable.</div> : null}
    </Sheet>
  );
}

export type { Paint, PaintType };
