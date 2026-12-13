import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Search, Plus, CheckSquare, Square, Pipette, Wand2, ShoppingCart, RotateCcw, Trash2, Check } from 'lucide-preact';
import { TopBar, PaintRow, BrandChips, Sheet, Field, Empty, Swatch, sortByHue, OWN_LABEL, OWN_COLOR } from '../ui';
import { nav, useRoute } from '../router';
import { allPaints, paint, brandName, BRANDS, TYPE_LABEL, TYPE_ORDER, labOf, paintSub, type Paint } from '../lib/paints';
import { addShopping, setOwn, setState, toast, uid, useStore, type Own, type PaintType } from '../lib/store';
import { deltaE2000, isHex, inkOn, rgbToHex, hexToRgb } from '../lib/color';

type StatusF = 'all' | 'owned' | 'low' | 'wish' | 'missing';
let LIB_UI = { q: '', brands: [] as string[], types: [] as PaintType[], status: 'all' as StatusF, sort: 'hue' as 'hue' | 'name' | 'brand' };

export function LibraryScreen() {
  const [ui, setUi] = useState(LIB_UI);
  const [limit, setLimit] = useState(80);
  const [inventory, setInventory] = useState(false);
  const [adding, setAdding] = useState(false);
  const owned = useStore((s) => s.owned);
  const custom = useStore((s) => s.custom);
  const overrides = useStore((s) => s.overrides);
  const hideDisc = useStore((s) => s.settings.hideDiscontinued);
  const up = (patch: Partial<typeof ui>) => { LIB_UI = { ...ui, ...patch }; setUi(LIB_UI); setLimit(80); };

  const { list } = useMemo(() => allPaints(), [custom, overrides]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of list) c[p.b] = (c[p.b] || 0) + 1;
    return c;
  }, [list]);

  const filtered = useMemo(() => {
    const t = ui.q.trim().toLowerCase();
    let out = list.filter((p) => {
      if (hideDisc && p.x && !owned[p.id]) return false;
      if (ui.brands.length && !ui.brands.includes(p.b)) return false;
      if (ui.types.length && !ui.types.includes(p.t)) return false;
      const s = owned[p.id]?.s;
      if (ui.status === 'owned' && s !== 'owned' && s !== 'low') return false;
      if (ui.status === 'low' && s !== 'low') return false;
      if (ui.status === 'wish' && s !== 'wish') return false;
      if (ui.status === 'missing' && (s === 'owned' || s === 'low')) return false;
      if (t && !`${p.n} ${p.c || ''} ${brandName(p.b)} ${p.l}`.toLowerCase().includes(t)) return false;
      return true;
    });
    if (ui.sort === 'hue') out = sortByHue(out);
    else if (ui.sort === 'name') out.sort((a, b) => a.n.localeCompare(b.n));
    else out.sort((a, b) => a.b.localeCompare(b.b) || a.l.localeCompare(b.l) || a.n.localeCompare(b.n));
    return out;
  }, [list, ui, owned, hideDisc]);

  const ownedN = Object.values(owned).filter((o) => o.s !== 'wish').length;
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setLimit((l) => l + 80); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [filtered.length > limit]);

  return (
    <>
      <TopBar title="Bibliothèque">
        <button class={`icon-btn ${inventory ? 'on' : ''}`} aria-label="Mode inventaire" onClick={() => { setInventory(!inventory); toast(!inventory ? 'Mode inventaire : touche une peinture pour la cocher' : 'Mode inventaire désactivé'); }}>
          {inventory ? <CheckSquare size={20} /> : <Square size={20} />}
        </button>
        <button class="icon-btn" aria-label="Ajouter une peinture" onClick={() => setAdding(true)}><Plus size={20} /></button>
      </TopBar>
      <main class="content">
        <div class="page">
          <div class="search"><Search size={16} /><input class="input" placeholder="Rechercher parmi les peintures" value={ui.q} onInput={(e) => up({ q: (e.target as HTMLInputElement).value })} /></div>
          <div class="seg mt2">
            {([['all', 'Tout'], ['owned', `À moi · ${ownedN}`], ['low', 'Vides'], ['wish', 'Envies'], ['missing', 'Manquantes']] as const).map(([k, l]) => (
              <button key={k} class={ui.status === k ? 'on' : ''} onClick={() => up({ status: k })}>{l}</button>
            ))}
          </div>
          <div class="mt2"><BrandChips value={ui.brands} counts={counts} onChange={(v) => up({ brands: v })} /></div>
          <div class="chips scroll mt2">
            {TYPE_ORDER.map((t) => (
              <button key={t} class={`chip ${ui.types.includes(t) ? 'on' : ''}`} onClick={() => up({ types: ui.types.includes(t) ? ui.types.filter((x) => x !== t) : [...ui.types, t] })}>{TYPE_LABEL[t]}</button>
            ))}
          </div>
          <div class="gap2 mt3">
            <span class="label" style="flex:1">{filtered.length} peintures</span>
            <div class="seg" style="width:200px">
              {([['hue', 'Teinte'], ['name', 'Nom'], ['brand', 'Gamme']] as const).map(([k, l]) => (
                <button key={k} class={ui.sort === k ? 'on' : ''} onClick={() => up({ sort: k })}>{l}</button>
              ))}
            </div>
          </div>
          <div class="panel rows mt2">
            {filtered.slice(0, limit).map((p) => {
              const s = owned[p.id]?.s;
              const mine = s === 'owned' || s === 'low';
              return (
                <PaintRow key={p.id} p={p} selected={inventory && mine}
                  onClick={() => inventory ? setOwn(p.id, mine ? null : 'owned') : nav('lib/p/' + encodeURIComponent(p.id))}
                  right={inventory ? (mine ? <CheckSquare size={20} class="accent" /> : <Square size={20} class="muted" />) : undefined} />
              );
            })}
            {!filtered.length ? <Empty title="Rien ici" text={ui.status === 'owned' ? 'Active le mode inventaire (case en haut) puis touche les peintures que tu as.' : 'Modifie la recherche ou les filtres.'} /> : null}
          </div>
          {filtered.length > limit ? <div ref={sentinel} class="label mt3" style="text-align:center">Chargement…</div> : null}
        </div>
      </main>
      {adding ? <CustomPaintSheet onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function CustomPaintSheet({ onClose, edit }: { onClose: () => void; edit?: Paint }) {
  const [n, setN] = useState(edit?.n || '');
  const [brand, setBrand] = useState(edit ? brandName(edit.b) : '');
  const [l, setL] = useState(edit?.l || '');
  const [h, setH] = useState(edit?.h || '#7A7A7A');
  const [t, setT] = useState<PaintType>(edit?.t || 'opaque');
  const ok = n.trim() && isHex(h);
  const save = () => {
    const hex = '#' + h.trim().replace('#', '').toUpperCase();
    const known = Object.entries(BRANDS).find(([, v]) => v.toLowerCase() === brand.trim().toLowerCase());
    const b = known ? known[0] : 'custom';
    setState((s) => {
      if (edit) {
        const c = s.custom.find((x) => x.id === edit.id);
        if (c) Object.assign(c, { n: n.trim(), l: l.trim() || (b === 'custom' ? brand.trim() : 'Perso'), h: hex, t, b });
      } else {
        const id = 'custom:' + uid();
        s.custom.push({ id, b, l: l.trim() || (b === 'custom' ? brand.trim() || 'Perso' : 'Perso'), n: n.trim(), h: hex, t });
        s.owned[id] = { s: 'owned' };
      }
    });
    toast(edit ? 'Peinture modifiée' : 'Peinture ajoutée à ta collection');
    onClose();
  };
  return (
    <Sheet title={edit ? 'Modifier la peinture' : 'Nouvelle peinture'} onClose={onClose}>
      <Field label="Nom"><input class="input" value={n} onInput={(e) => setN((e.target as HTMLInputElement).value)} placeholder="Mélange perso, nouvelle référence…" /></Field>
      <div class="grid2 mt3">
        <Field label="Marque"><input class="input" list="brandlist" value={brand} onInput={(e) => setBrand((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Gamme"><input class="input" value={l} onInput={(e) => setL((e.target as HTMLInputElement).value)} /></Field>
      </div>
      <datalist id="brandlist">{Object.values(BRANDS).map((b) => <option key={b} value={b} />)}</datalist>
      <div class="grid2 mt3">
        <Field label="Couleur">
          <div class="gap2"><input type="color" value={isHex(h) ? '#' + h.replace('#', '') : '#777777'} onInput={(e) => setH((e.target as HTMLInputElement).value.toUpperCase())} style="width:44px;height:40px;border:1px solid rgb(var(--border-strong));background:none;padding:0" />
            <input class="input mono" value={h} onInput={(e) => setH((e.target as HTMLInputElement).value)} /></div>
        </Field>
        <Field label="Type">
          <select class="input" value={t} onChange={(e) => setT((e.target as HTMLSelectElement).value as PaintType)}>
            {TYPE_ORDER.map((x) => <option key={x} value={x}>{TYPE_LABEL[x]}</option>)}
          </select>
        </Field>
      </div>
      <button class="btn btn-block mt4" disabled={!ok} onClick={save}>{edit ? 'Enregistrer' : 'Ajouter'}</button>
    </Sheet>
  );
}

export function PaintDetailScreen() {
  const { parts } = useRoute();
  const id = parts[2];
  useStore((s) => s.overrides[id] + (s.custom.length));
  const p = paint(id);
  const own = useStore((s) => s.owned[id]);
  const recipes = useStore((s) => s.recipes.filter((r) => r.items.some((i) => i.id === id)));
  const [hexEdit, setHexEdit] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const ownedMap = useStore((s) => s.owned);

  const equiv = useMemo(() => {
    if (!p) return { perBrand: [] as { p: Paint; de: number }[], overall: [] as { p: Paint; de: number }[] };
    const L = labOf(p);
    const sameFamily = (q: Paint) => (p.t === 'metallic') === (q.t === 'metallic');
    const scored = allPaints().list.filter((q) => q.id !== p.id && !q.x && sameFamily(q) && (!onlyMine || ownedMap[q.id]?.s === 'owned' || ownedMap[q.id]?.s === 'low'))
      .map((q) => ({ p: q, de: deltaE2000(L, labOf(q)) }));
    scored.sort((a, b) => a.de - b.de);
    const seen = new Set<string>();
    const perBrand = scored.filter((x) => x.p.b !== p.b && !seen.has(x.p.b) && seen.add(x.p.b));
    return { perBrand, overall: scored.slice(0, 6) };
  }, [p?.h, onlyMine]);

  if (!p) return (<><TopBar title="Peinture" backTo="lib" /><main class="content"><Empty title="Peinture introuvable" /></main></>);
  const status = own?.s;

  return (
    <>
      <TopBar title={p.n} backTo="lib" />
      <main class="content">
        <div class="compare" style="height:120px;grid-template-columns:1fr;border-left:0;border-right:0;border-top:0">
          <div style={{ background: p.h, color: inkOn(p.h), justifyContent: 'space-between' }}>
            <span>{p.h}</span><span>{TYPE_LABEL[p.t]}</span>
          </div>
        </div>
        <div class="page">
          <div class="label">{paintSub(p)}</div>
          {p.a ? <div class="badge tone-mid mt2">Hex estimé — à calibrer</div> : null}
          {p.calibrated ? <div class="badge tone-ok mt2">Calibrée par toi</div> : null}
          {p.x ? <div class="badge tone-info mt2" style="margin-left:6px">Discontinuée</div> : null}

          <div class="seg mt3">
            {([null, 'owned', 'low', 'wish'] as (Own | null)[]).map((k) => (
              <button key={String(k)} class={(status ?? null) === k ? 'on' : ''} onClick={() => setOwn(p.id, k)}>
                {k ? <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '9999px', background: OWN_COLOR[k], marginRight: '6px' }} /> : null}
                {k ? OWN_LABEL[k] : 'Non'}
              </button>
            ))}
          </div>
          <div class="field mt3"><span class="label">Note</span>
            <input class="input" placeholder="Pot sec, acheté chez…, idéal en glacis…" value={own?.note || ''} disabled={!status}
              onInput={(e) => setState((s) => { if (s.owned[p.id]) s.owned[p.id].note = (e.target as HTMLInputElement).value; })} />
          </div>

          <div class="btn-row mt3">
            <button class="btn" onClick={() => nav('match/' + p.h.slice(1))}><Wand2 size={18} />Mélanges</button>
            <button class="btn btn-ghost" onClick={() => { addShopping(`${p.n} (${brandName(p.b)})`, p.id); toast('Ajoutée aux courses'); }}><ShoppingCart size={18} />Courses</button>
          </div>

          <div class="section mt4">
            <div class="label">Couleur de référence</div>
            <div class="panel panel-body">
              <div class="prose" style="font-size:13px">Les couleurs viennent de nuanciers publics : le pot réel peut différer. Recalibre à partir d’une photo de ta propre goutte séchée.</div>
              <div class="btn-row mt3">
                <button class="btn btn-ghost btn-sm" onClick={() => nav('pick?calibrate=' + encodeURIComponent(p.id))}><Pipette size={16} />Depuis une photo</button>
                <button class="btn btn-ghost btn-sm" onClick={() => setHexEdit(p.h)}>Saisir un hex</button>
                {p.calibrated ? <button class="btn btn-ghost btn-sm" onClick={() => setState((s) => { delete s.overrides[p.id]; })}><RotateCcw size={16} />Origine</button> : null}
              </div>
            </div>
          </div>

          <div class="section mt4">
            <div class="label">Équivalents</div>
            <div class="chips" style="margin-bottom:8px"><button class={`chip ${onlyMine ? 'on' : ''}`} onClick={() => setOnlyMine(!onlyMine)}>{onlyMine ? <Check size={12} /> : null}Dans ma collection</button></div>
            <div class="panel rows">
              {(onlyMine ? equiv.overall : equiv.perBrand.slice(0, 10)).map(({ p: q, de }) => (
                <PaintRow key={q.id} p={q} onClick={() => nav('lib/p/' + encodeURIComponent(q.id))}
                  right={<span class={`badge tone-${de < 2.5 ? 'ok' : de < 6 ? 'mid' : 'far'}`}>ΔE {de.toFixed(1)}</span>} />
              ))}
              {onlyMine && !equiv.overall.length ? <Empty title="Aucune peinture à toi" text="Coche d’abord ta collection." /> : null}
            </div>
          </div>

          {recipes.length ? (
            <div class="section mt4">
              <div class="label">Utilisée dans {recipes.length} recette(s)</div>
              <div class="panel rows">
                {recipes.map((r) => (
                  <button key={r.id} class="row" onClick={() => nav('more/recipe/' + r.id)}>
                    <Swatch hex={r.hex} /><div class="main"><div class="name">{r.name}</div><div class="sub mono">{r.hex}</div></div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {p.custom ? (
            <div class="btn-row mt4">
              <button class="btn btn-ghost" onClick={() => setEditing(true)}>Modifier</button>
              <button class="btn btn-danger" onClick={() => { if (confirm('Supprimer cette peinture ?')) { setState((s) => { s.custom = s.custom.filter((c) => c.id !== p.id); delete s.owned[p.id]; }); nav('lib', true); } }}><Trash2 size={16} />Supprimer</button>
            </div>
          ) : null}
        </div>
      </main>
      {hexEdit !== null ? (
        <Sheet title="Couleur de référence" onClose={() => setHexEdit(null)}>
          <div class="gap2">
            <input type="color" value={isHex(hexEdit) ? '#' + hexEdit.replace('#', '') : p.h} onInput={(e) => setHexEdit((e.target as HTMLInputElement).value.toUpperCase())} style="width:44px;height:40px;border:1px solid rgb(var(--border-strong));background:none;padding:0" />
            <input class="input mono" value={hexEdit} onInput={(e) => setHexEdit((e.target as HTMLInputElement).value)} />
          </div>
          <button class="btn btn-block mt3" disabled={!isHex(hexEdit)} onClick={() => {
            const hx = rgbToHex(hexToRgb(hexEdit));
            setState((s) => {
              const c = s.custom.find((x) => x.id === p.id);
              if (c) c.h = hx; else s.overrides[p.id] = hx;
            });
            setHexEdit(null); toast('Couleur mise à jour');
          }}>Appliquer</button>
        </Sheet>
      ) : null}
      {editing ? <CustomPaintSheet edit={p} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
