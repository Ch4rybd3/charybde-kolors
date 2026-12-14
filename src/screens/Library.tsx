import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Search, Plus, CheckSquare, Square, Pipette, Wand2, ShoppingCart, RotateCcw, Trash2, Check, Package, AlertTriangle, Palette } from 'lucide-preact';
import { TopBar, PaintRow, BrandChips, Sheet, Field, Empty, Swatch, sortByHue, OWN_LABEL, OWN_COLOR, HazardBadge } from '../ui';
import { nav, useRoute } from '../router';
import { allPaints, paint, brandName, BRANDS, TYPE_LABEL, TYPE_ORDER, labOf, paintSub, SETS, setOf, setsWith, HAZARD, type Paint, type PaintSet } from '../lib/paints';
import { addShopping, setOwn, setState, toast, uid, useStore, type Own, type PaintType, type Hazard } from '../lib/store';
import { deltaE2000, isHex, inkOn, rgbToHex, hexToRgb } from '../lib/color';

type StatusF = 'all' | 'owned' | 'low' | 'wish' | 'missing';
let LIB_UI = { q: '', brands: [] as string[], lines: [] as string[], status: 'all' as StatusF, sort: 'hue' as 'hue' | 'name' | 'brand', view: 'paints' as 'paints' | 'sets', noToxic: false };
const lineKey = (p: { b: string; l: string }) => p.b + '|' + p.l;
const shortBrand = (b: string) => brandName(b).replace(/ \(.*\)/, '').replace('The Army Painter', 'Army Painter').replace('AK Interactive', 'AK');

export function LibraryScreen() {
  const [ui, setUi] = useState(LIB_UI);
  const [limit, setLimit] = useState(80);
  const [inventory, setInventory] = useState(false);
  const [adding, setAdding] = useState(false);
  const owned = useStore((s) => s.owned);
  const custom = useStore((s) => s.custom);
  const overrides = useStore((s) => s.overrides);
  const toxic = useStore((s) => s.toxic);
  const hideDisc = useStore((s) => s.settings.hideDiscontinued);
  const up = (patch: Partial<typeof ui>) => { LIB_UI = { ...ui, ...patch }; setUi(LIB_UI); setLimit(80); };

  const { list } = useMemo(() => allPaints(), [custom, overrides, toxic]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of list) c[p.b] = (c[p.b] || 0) + 1;
    return c;
  }, [list]);

  // Real product ranges of the selected brands, biggest first
  const lines = useMemo(() => {
    if (!ui.brands.length) return [];
    const c = new Map<string, { b: string; l: string; n: number }>();
    for (const p of list) {
      if (!ui.brands.includes(p.b) || (hideDisc && p.x && !owned[p.id])) continue;
      const k = lineKey(p);
      const e = c.get(k) || { b: p.b, l: p.l, n: 0 };
      e.n++; c.set(k, e);
    }
    return [...c.entries()].sort((a, b) => a[1].b.localeCompare(b[1].b) || b[1].n - a[1].n);
  }, [list, ui.brands, hideDisc]);

  const filtered = useMemo(() => {
    const t = ui.q.trim().toLowerCase();
    const activeLines = ui.lines.filter((k) => ui.brands.includes(k.split('|')[0]));
    let out = list.filter((p) => {
      if (hideDisc && p.x && !owned[p.id]) return false;
      if (ui.brands.length && !ui.brands.includes(p.b)) return false;
      if (activeLines.length && !activeLines.includes(lineKey(p))) return false;
      if (ui.noToxic && p.z) return false;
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
    else out.sort((a, b) => a.b.localeCompare(b.b) || a.l.localeCompare(b.l) || (a.c || a.n).localeCompare(b.c || b.n, undefined, { numeric: true }));
    return out;
  }, [list, ui, owned, hideDisc]);

  const sets = useMemo(() => {
    const t = ui.q.trim().toLowerCase();
    return SETS.filter((st) => (!ui.brands.length || ui.brands.includes(st.b)) &&
      (!t || `${st.n} ${st.ref} ${brandName(st.b)} ${st.l}`.toLowerCase().includes(t)));
  }, [ui.q, ui.brands]);

  const ownedN = Object.values(owned).filter((o) => o.s !== 'wish').length;
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setLimit((l) => l + 80); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [filtered.length > limit, ui.view]);

  return (
    <>
      <TopBar title="Bibliothèque">
        {ui.view === 'paints' ? (
          <button class={`icon-btn ${inventory ? 'on' : ''}`} aria-label="Mode inventaire" onClick={() => { setInventory(!inventory); toast(!inventory ? 'Mode inventaire : touche une peinture pour la cocher' : 'Mode inventaire désactivé'); }}>
            {inventory ? <CheckSquare size={20} /> : <Square size={20} />}
          </button>
        ) : null}
        <button class="icon-btn" aria-label="Ajouter une peinture" onClick={() => setAdding(true)}><Plus size={20} /></button>
      </TopBar>
      <main class="content">
        <div class="page">
          <div class="seg">
            <button class={ui.view === 'paints' ? 'on' : ''} onClick={() => up({ view: 'paints' })}>Peintures</button>
            <button class={ui.view === 'sets' ? 'on' : ''} onClick={() => up({ view: 'sets' })}><Package size={14} style="vertical-align:-2px;margin-right:6px" />Sets · {SETS.length}</button>
          </div>
          <div class="search mt2"><Search size={16} /><input class="input" placeholder={ui.view === 'sets' ? 'Rechercher un set (nom, référence)' : 'Rechercher parmi les peintures'} value={ui.q} onInput={(e) => up({ q: (e.target as HTMLInputElement).value })} /></div>
          <div class="mt2"><BrandChips value={ui.brands} counts={counts} onChange={(v) => up({ brands: v })} /></div>

          {ui.view === 'paints' ? (
            <>
              {lines.length > 1 ? (
                <div class="chips scroll mt2">
                  <button class={`chip ${!ui.lines.some((k) => lines.some(([lk]) => lk === k)) ? 'on' : ''}`} onClick={() => up({ lines: [] })}>Toutes gammes</button>
                  {lines.map(([k, e]) => (
                    <button key={k} class={`chip ${ui.lines.includes(k) ? 'on' : ''}`} style="text-transform:none;letter-spacing:0;font-size:12px"
                      onClick={() => up({ lines: ui.lines.includes(k) ? ui.lines.filter((x) => x !== k) : [...ui.lines, k] })}>
                      {ui.brands.length > 1 ? shortBrand(e.b) + ' · ' : ''}{e.l}<span class="muted">{e.n}</span>
                    </button>
                  ))}
                </div>
              ) : !ui.brands.length ? <div class="label mt2">Choisis une marque pour filtrer par gamme</div> : null}
              <div class="seg mt2">
                {([['all', 'Tout'], ['owned', `À moi · ${ownedN}`], ['low', 'Vides'], ['wish', 'Envies'], ['missing', 'Manquantes']] as const).map(([k, l]) => (
                  <button key={k} class={ui.status === k ? 'on' : ''} onClick={() => up({ status: k })}>{l}</button>
                ))}
              </div>
              <div class="gap2 mt3">
                <button class={`chip ${ui.noToxic ? 'on' : ''}`} onClick={() => up({ noToxic: !ui.noToxic })}>{ui.noToxic ? <Check size={12} /> : null}Sans toxiques</button>
                <span class="label" style="flex:1;text-align:right;margin-right:4px">{filtered.length}</span>
                <div class="seg" style="width:180px">
                  {([['hue', 'Teinte'], ['name', 'Nom'], ['brand', 'Réf.']] as const).map(([k, l]) => (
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
            </>
          ) : (
            <div class="panel rows mt3">
              {sets.map((st) => <SetRow key={st.id} st={st} owned={owned} />)}
              {!sets.length ? <Empty icon={Package} title="Aucun set" text="Les sets connus couvrent Golden SoFlat et AK (3rd Gen, Quick Gen) pour l’instant." /> : null}
            </div>
          )}
        </div>
      </main>
      {adding ? <CustomPaintSheet onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function SetRow({ st, owned }: { st: PaintSet; owned: Record<string, { s: Own }> }) {
  const ps = st.p.map((id) => paint(id)).filter(Boolean) as Paint[];
  const have = ps.filter((p) => owned[p.id]?.s === 'owned' || owned[p.id]?.s === 'low').length;
  return (
    <button class="row" style="align-items:flex-start;padding-top:10px;padding-bottom:10px" onClick={() => nav('lib/set/' + encodeURIComponent(st.id))}>
      <div class="main">
        <div class="name">{st.n}</div>
        <div class="sub">{shortBrand(st.b)} · {st.l} · {st.ref}</div>
        <div class="dropbar mt2" style="height:14px">{ps.map((p) => <div key={p.id} style={{ flex: 1, background: p.h }} />)}</div>
      </div>
      <span class={`badge ${have === ps.length ? 'tone-ok' : 'tone-info'}`}>{have}/{ps.length}</span>
    </button>
  );
}

export function SetDetailScreen() {
  const { parts } = useRoute();
  const st = setOf(parts[2]);
  const owned = useStore((s) => s.owned);
  useStore((s) => s.toxic);
  if (!st) return (<><TopBar title="Set" backTo="lib" /><main class="content"><Empty title="Set introuvable" /></main></>);
  const ps = st.p.map((id) => paint(id)).filter(Boolean) as Paint[];
  const isMine = (id: string) => owned[id]?.s === 'owned' || owned[id]?.s === 'low';
  const have = ps.filter((p) => isMine(p.id)).length;
  const tox = ps.filter((p) => p.z);
  const bulk = (s: Own) => {
    setState((x) => { for (const p of ps) if (!(s === 'wish' && isMine(p.id))) x.owned[p.id] = { ...(x.owned[p.id] || {}), s }; });
    toast(s === 'owned' ? `${ps.length} peintures ajoutées à ta collection` : `${ps.length - have} peintures en envies`);
  };
  return (
    <>
      <TopBar title={st.n} backTo="lib" />
      <main class="content">
        <div class="dropbar" style="height:56px;border-left:0;border-right:0;border-top:0">{ps.map((p) => <div key={p.id} style={{ flex: 1, background: p.h }} />)}</div>
        <div class="page">
          <div class="label">{brandName(st.b)} · {st.l} · {st.ref} · {ps.length} peintures</div>
          <div class="gap2 mt2"><span class={`badge ${have === ps.length ? 'tone-ok' : 'tone-info'}`}>{have}/{ps.length} possédées</span>
            {tox.length ? <span class="badge tone-bad">⚠ {tox.length} pigment{tox.length > 1 ? 's' : ''} toxique{tox.length > 1 ? 's' : ''}</span> : null}</div>
          <div class="btn-row mt3">
            <button class="btn" disabled={have === ps.length} onClick={() => bulk('owned')}><Check size={18} />J’ai ce set</button>
            <button class="btn btn-ghost" disabled={have === ps.length} onClick={() => bulk('wish')}>Envies</button>
          </div>
          <div class="btn-row mt2">
            <button class="btn btn-ghost" onClick={() => { addShopping(`Set ${st.ref} ${st.n} (${shortBrand(st.b)})`); toast('Set ajouté aux courses'); }}><ShoppingCart size={18} />Set aux courses</button>
            {have > 0 && have < ps.length ? (
              <button class="btn btn-ghost" onClick={() => { ps.filter((p) => !isMine(p.id)).forEach((p) => addShopping(`${p.n} (${shortBrand(p.b)})`, p.id)); toast(`${ps.length - have} manquante(s) aux courses`); }}>Manquantes seules</button>
            ) : null}
          </div>
          <div class="section mt4">
            <div class="label">Contenu — touche la case pour cocher une peinture seule</div>
            <div class="panel rows">
              {ps.map((p) => (
                <PaintRow key={p.id} p={p} onClick={() => nav('lib/p/' + encodeURIComponent(p.id))}
                  right={<span role="checkbox" aria-checked={isMine(p.id)} onClick={(e) => { e.stopPropagation(); setOwn(p.id, isMine(p.id) ? null : 'owned'); }} style="padding:8px;margin:-8px">
                    {isMine(p.id) ? <CheckSquare size={22} class="accent" /> : <Square size={22} class="muted" />}</span>} />
              ))}
            </div>
          </div>
          {tox.length ? (
            <div class="panel panel-body mt3 tone-bad" style="font-size:13px">
              <div class="gap2"><AlertTriangle size={16} /><b>Pigments à risque dans ce set</b></div>
              <div class="secondary mt2">{tox.map((p) => `${p.n} (${HAZARD[p.z!].label})`).join(', ')}. Pas d’aérographe, pas de pinceau à la bouche, eau de rinçage à ne pas verser à l’évier.</div>
            </div>
          ) : null}
        </div>
      </main>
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
              <button key={String(k)} class={(status ?? null) === k ? 'on' : ''} onClick={() => {
                setOwn(p.id, k);
                if (k === 'wish' && p.z) toast(`⚠ ${p.n} contient du ${HAZARD[p.z].label.toLowerCase()} — ajoutée aux envies`);
              }}>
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
            <button class="btn btn-ghost" onClick={() => nav('atelier?hex=' + p.h.slice(1))}><Palette size={18} />Atelier</button>
            <button class="btn btn-ghost" onClick={() => { addShopping(`${p.n} (${brandName(p.b)})`, p.id); toast('Ajoutée aux courses'); }}><ShoppingCart size={18} />Courses</button>
          </div>

          <HazardPanel p={p} />

          {setsWith(p.id).length ? (
            <div class="section mt4">
              <div class="label">Dans les sets</div>
              <div class="panel rows">{setsWith(p.id).map((st) => <SetRow key={st.id} st={st} owned={ownedMap} />)}</div>
            </div>
          ) : null}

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

function HazardPanel({ p }: { p: Paint }) {
  const manual = useStore((s) => s.toxic[p.id]);
  const z = p.z;
  return (
    <div class="section mt4">
      <div class="label">Toxicité</div>
      <div class="panel panel-body">
        {z ? (
          <>
            <div class="gap2"><HazardBadge z={z} long /><span class="secondary" style="font-size:13px">{HAZARD[z].level === 'high' ? 'Pigment toxique' : 'Pigment à précautions'}</span></div>
            <p class="prose mt2" style="font-size:13px;margin-bottom:0">{HAZARD[z].note}</p>
          </>
        ) : (
          <div class="secondary" style="font-size:13px">Aucun pigment à risque connu{p.b === 'golden' ? '' : ' (détection limitée aux gammes artistes Golden : vérifie l’étiquette)'}.</div>
        )}
        <div class="btn-row mt3">
          {z && manual !== 'none' ? <button class="btn btn-ghost btn-sm" onClick={() => setState((s) => { s.toxic[p.id] = 'none'; })}>Ce n’est pas toxique</button> : null}
          {!z ? <button class="btn btn-ghost btn-sm" onClick={() => setState((s) => { s.toxic[p.id] = 'x'; })}>Marquer toxique</button> : null}
          {manual ? <button class="btn btn-ghost btn-sm" onClick={() => setState((s) => { delete s.toxic[p.id]; })}><RotateCcw size={14} />Réinitialiser</button> : null}
        </div>
      </div>
    </div>
  );
}
