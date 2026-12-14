import { useMemo, useRef, useState } from 'preact/hooks';
import { ShoppingCart, BookOpen, Palette, Settings, HardDriveDownload, Info, ChevronRight, Trash2, Plus, Check, Wand2, Droplet, Share2, Upload } from 'lucide-preact';
import { Capacitor } from '@capacitor/core';
import { TopBar, Empty, Swatch, Switch, Field, PaintPickerSheet, fmtDate } from '../ui';
import { nav, useRoute } from '../router';
import { getState, replaceState, setState, toast, uid, useStore, type Recipe } from '../lib/store';
import { paint, brandName } from '../lib/paints';
import { exportPhotos, importPhotos } from '../lib/photos';
import { hexToRgb, rgbToHsl, hslToHex, isHex, verdict, inkOn } from '../lib/color';

export function MoreScreen() {
  const shopN = useStore((s) => s.shopping.filter((x) => !x.done).length);
  const recN = useStore((s) => s.recipes.length);
  const items: [string, any, string, string?][] = [
    ['more/shop', ShoppingCart, 'Liste de courses', shopN ? String(shopN) : undefined],
    ['more/recipes', BookOpen, 'Recettes enregistrées', recN ? String(recN) : undefined],
    ['atelier', Palette, 'Atelier de mélange & harmonies'],
    ['more/settings', Settings, 'Réglages'],
    ['more/backup', HardDriveDownload, 'Sauvegarde & restauration'],
    ['more/about', Info, 'À propos & sources'],
  ];
  return (
    <>
      <TopBar />
      <main class="content">
        <div class="page">
          <div class="panel rows">
            {items.map(([to, I, label, badge]) => (
              <button key={to} class="row" onClick={() => nav(to)}>
                <I size={20} class="muted" /><div class="main"><div class="name">{label}</div></div>
                {badge ? <span class="badge tone-ok">{badge}</span> : null}<ChevronRight size={18} class="muted" />
              </button>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

export function ShoppingScreen() {
  const items = useStore((s) => s.shopping);
  const [txt, setTxt] = useState('');
  const [pick, setPick] = useState(false);
  const lowPaints = useStore((s) => Object.entries(s.owned).filter(([, o]) => o.s === 'low' || o.s === 'wish').map(([id]) => id));
  const lowResins = useStore((s) => s.resins.filter((r) => r.total && r.left / r.total < 0.15));
  const toggle = (id: string) => setState((s) => {
    const it = s.shopping.find((x) => x.id === id);
    if (!it) return;
    it.done = !it.done;
    // ticking a paint you bought puts it in the collection
    if (it.done && it.paintId) s.owned[it.paintId] = { ...(s.owned[it.paintId] || {}), s: 'owned' };
  });
  const suggest = () => {
    let n = 0;
    setState((s) => {
      for (const id of lowPaints) {
        if (s.shopping.some((x) => x.paintId === id && !x.done)) continue;
        const p = paint(id); if (!p) continue;
        s.shopping.unshift({ id: uid(), label: `${p.n} (${brandName(p.b)})`, paintId: id, done: false, created: Date.now() }); n++;
      }
      for (const r of lowResins) {
        const label = `Résine ${r.brand} ${r.name}`.trim();
        if (s.shopping.some((x) => x.label === label && !x.done)) continue;
        s.shopping.unshift({ id: uid(), label, done: false, created: Date.now() }); n++;
      }
    });
    toast(n ? `${n} article(s) ajouté(s)` : 'Rien à ajouter');
  };
  const todo = items.filter((x) => !x.done), done = items.filter((x) => x.done);
  const share = async () => {
    const text = 'Courses Charybde Kolors\n' + todo.map((x) => '• ' + x.label).join('\n');
    try {
      if (Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ text }); }
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Liste copiée'); }
    } catch { /* cancelled */ }
  };
  return (
    <>
      <TopBar title="Liste de courses" backTo="more">
        {todo.length ? <button class="icon-btn" aria-label="Partager" onClick={share}><Share2 size={20} /></button> : null}
      </TopBar>
      <main class="content">
        <div class="page">
          <div class="gap2">
            <input class="input" placeholder="Pinceau 0, pots vides, IPA…" value={txt} onInput={(e) => setTxt((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && txt.trim()) { setState((s) => { s.shopping.unshift({ id: uid(), label: txt.trim(), done: false, created: Date.now() }); }); setTxt(''); } }} />
            <button class="btn" disabled={!txt.trim()} onClick={() => { setState((s) => { s.shopping.unshift({ id: uid(), label: txt.trim(), done: false, created: Date.now() }); }); setTxt(''); }}><Plus size={18} /></button>
          </div>
          <div class="btn-row mt2">
            <button class="btn btn-ghost btn-sm" onClick={() => setPick(true)}><Droplet size={16} />Une peinture</button>
            <button class="btn btn-ghost btn-sm" onClick={suggest}>Vides, envies & résines basses</button>
          </div>
          <div class="panel rows mt3">
            {todo.map((it) => <ShopRow key={it.id} it={it} onToggle={() => toggle(it.id)} />)}
            {!todo.length ? <Empty icon={ShoppingCart} title="Liste vide" text="Les peintures manquantes d’une recette arrivent ici en un geste." /> : null}
          </div>
          {done.length ? (
            <div class="section mt4">
              <div class="label">Achetés · {done.length}<button class="icon-btn" style="width:28px;height:28px" aria-label="Vider" onClick={() => setState((s) => { s.shopping = s.shopping.filter((x) => !x.done); })}><Trash2 size={14} /></button></div>
              <div class="panel rows" style="opacity:.6">{done.map((it) => <ShopRow key={it.id} it={it} onToggle={() => toggle(it.id)} />)}</div>
            </div>
          ) : null}
        </div>
      </main>
      {pick ? <PaintPickerSheet title="Ajouter une peinture" onClose={() => setPick(false)} onPick={(p) => {
        setState((s) => { if (!s.shopping.some((x) => x.paintId === p.id && !x.done)) s.shopping.unshift({ id: uid(), label: `${p.n} (${brandName(p.b)})`, paintId: p.id, done: false, created: Date.now() }); });
        setPick(false);
      }} /> : null}
    </>
  );
}

function ShopRow({ it, onToggle }: { it: { id: string; label: string; paintId?: string; done: boolean }; onToggle: () => void }) {
  const p = it.paintId ? paint(it.paintId) : undefined;
  return (
    <div class="row">
      <button class="icon-btn" aria-label="Cocher" onClick={onToggle} style={{ border: '1px solid rgb(var(--border-strong))', width: '28px', height: '28px', color: it.done ? 'rgb(var(--accent))' : 'transparent' }}><Check size={16} /></button>
      {p ? <Swatch hex={p.h} size="sm" /> : null}
      <div class="main"><div class="name" style={it.done ? 'text-decoration:line-through' : ''}>{it.label}</div>{p ? <div class="sub">{p.l}{p.c ? ' · ' + p.c : ''}</div> : null}</div>
      <button class="icon-btn" aria-label="Supprimer" onClick={() => setState((s) => { s.shopping = s.shopping.filter((x) => x.id !== it.id); })}><Trash2 size={16} /></button>
    </div>
  );
}

export function RecipesScreen() {
  const recipes = useStore((s) => s.recipes);
  const projects = useStore((s) => s.projects);
  return (
    <>
      <TopBar title="Recettes" backTo="more" />
      <main class="content">
        <div class="page">
          <div class="panel rows">
            {recipes.map((r) => (
              <button key={r.id} class="row" onClick={() => nav('more/recipe/' + r.id)}>
                <Swatch hex={r.hex} />
                <div class="main"><div class="name">{r.name}</div>
                  <div class="sub">{r.items.map((i) => (r.items.length > 1 ? i.drops + '× ' : '') + (paint(i.id)?.n || '?')).join(' + ')}</div></div>
                {r.projectId ? <span class="label">{projects.find((p) => p.id === r.projectId)?.name}</span> : null}
              </button>
            ))}
            {!recipes.length ? <Empty icon={BookOpen} title="Aucune recette" text="Relève une couleur, choisis un mélange et enregistre-le.">
              <button class="btn" onClick={() => nav('pick')}><Wand2 size={18} />Pipette</button></Empty> : null}
          </div>
        </div>
      </main>
    </>
  );
}

export function RecipeDetailScreen() {
  const { parts } = useRoute();
  const r = useStore((s) => s.recipes.find((x) => x.id === parts[2]));
  const projects = useStore((s) => s.projects);
  const owned = useStore((s) => s.owned);
  if (!r) return (<><TopBar title="Recette" backTo="more/recipes" /><main class="content"><Empty title="Recette introuvable" /></main></>);
  const upd = (fn: (x: Recipe) => void) => setState((s) => { const x = s.recipes.find((y) => y.id === r.id); if (x) fn(x); });
  const v = verdict(r.de);
  const total = r.items.reduce((s, i) => s + i.drops, 0);
  return (
    <>
      <TopBar title={r.name} backTo="more/recipes" />
      <main class="content">
        <div class="page">
          <div class="compare">
            <div style={{ background: r.target, color: inkOn(r.target) }}>Cible {r.target}</div>
            <div style={{ background: r.hex, color: inkOn(r.hex) }}>Mélange {r.hex}</div>
          </div>
          <div class="gap2 mt2"><span class={`badge tone-${v.tone}`}>ΔE {r.de.toFixed(2)}</span><span class="secondary">{v.label}</span><span class="spacer" /><span class="label">{fmtDate(r.created)}</span></div>
          {r.items.length > 1 ? <div class="dropbar mt3">{r.items.map((i) => <div key={i.id} style={{ flex: i.drops, background: paint(i.id)?.h }} />)}</div> : null}
          <div class="panel rows mt2">
            {r.items.map((i) => {
              const p = paint(i.id);
              if (!p) return null;
              const mine = owned[i.id]?.s === 'owned' || owned[i.id]?.s === 'low';
              return (
                <button key={i.id} class="row" onClick={() => nav('lib/p/' + encodeURIComponent(i.id))}>
                  {r.items.length > 1 ? <span class="drops">{i.drops}×</span> : null}
                  <Swatch hex={p.h} own={owned[i.id]?.s} />
                  <div class="main"><div class="name">{p.n}</div><div class="sub">{brandName(p.b)} · {p.l}</div></div>
                  {!mine ? <span class="badge tone-info">à acheter</span> : null}
                </button>
              );
            })}
          </div>
          {r.items.length > 1 ? <div class="label mt2">{total} gouttes · ≈ {(total * 0.04).toFixed(2).replace('.', ',')} ml</div> : null}
          <div class="mt4"><Field label="Nom"><input class="input" value={r.name} onInput={(e) => upd((x) => { x.name = (e.target as HTMLInputElement).value; })} /></Field></div>
          <div class="field mt3"><span class="label">Projet</span>
            <select class="input" value={r.projectId || ''} onChange={(e) => upd((x) => { x.projectId = (e.target as HTMLSelectElement).value || undefined; })}>
              <option value="">— Aucun —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div class="field mt3"><span class="label">Notes</span><textarea class="input" value={r.note || ''} placeholder="Diluer 1:1, en glacis sur la base…" onInput={(e) => upd((x) => { x.note = (e.target as HTMLTextAreaElement).value; })} /></div>
          <div class="btn-row mt4">
            <button class="btn btn-ghost" onClick={() => nav('match/' + r.target.slice(1))}><Wand2 size={18} />Recalculer</button>
            <button class="btn btn-danger" onClick={() => { setState((s) => { s.recipes = s.recipes.filter((x) => x.id !== r.id); }); nav('more/recipes', true); }}><Trash2 size={16} />Supprimer</button>
          </div>
        </div>
      </main>
    </>
  );
}

export function HarmonyScreen() {
  const [hex, setHex] = useState('#22D8E6');
  const h = isHex(hex) ? '#' + hex.replace('#', '') : '#808080';
  const [H, S, L] = rgbToHsl(hexToRgb(h));
  const sets = useMemo(() => [
    ['Complémentaire', [h, hslToHex(H + 180, S, L)]],
    ['Complémentaires adjacentes', [h, hslToHex(H + 150, S, L), hslToHex(H + 210, S, L)]],
    ['Triade', [h, hslToHex(H + 120, S, L), hslToHex(H + 240, S, L)]],
    ['Analogue', [hslToHex(H - 30, S, L), h, hslToHex(H + 30, S, L)]],
    ['Tétrade', [h, hslToHex(H + 90, S, L), hslToHex(H + 180, S, L), hslToHex(H + 270, S, L)]],
    ['Valeurs (ombre → lumière)', [hslToHex(H, S, Math.max(6, L - 30)), hslToHex(H, S, Math.max(4, L - 15)), h, hslToHex(H, S * 0.9, Math.min(94, L + 15)), hslToHex(H, S * 0.7, Math.min(97, L + 30))]],
  ] as [string, string[]][], [h]);
  return (
    <>
      <TopBar title="Harmonies" backTo="more" />
      <main class="content">
        <div class="page">
          <div class="gap2">
            <input type="color" value={h} onInput={(e) => setHex((e.target as HTMLInputElement).value.toUpperCase())} style="width:48px;height:40px;border:1px solid rgb(var(--border-strong));background:none;padding:0" />
            <input class="input mono" value={hex} onInput={(e) => setHex((e.target as HTMLInputElement).value)} />
          </div>
          <p class="label mt2" style="text-transform:none;letter-spacing:0">Touche une couleur pour trouver la peinture ou le mélange correspondant.</p>
          {sets.map(([name, cols]) => (
            <div key={name} class="section mt4">
              <div class="label">{name}</div>
              <div class="harmony" style={{ gridTemplateColumns: `repeat(${cols.length}, 1fr)` }}>
                {cols.map((c, i) => <button key={i} style={{ background: c, color: inkOn(c), fontFamily: 'var(--font-mono)', fontSize: '10px' }} onClick={() => nav('match/' + c.slice(1))}>{c}</button>)}
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

export function SettingsScreen() {
  const s = useStore((x) => x.settings);
  const set = (fn: (x: typeof s) => void) => setState((st) => { fn(st.settings); });
  return (
    <>
      <TopBar title="Réglages" backTo="more" />
      <main class="content">
        <div class="page">
          <div class="section">
            <div class="label">Thème</div>
            <div class="seg">
              <button class={s.theme === 'dark' ? 'on' : ''} onClick={() => set((x) => { x.theme = 'dark'; })}>Sombre</button>
              <button class={s.theme === 'light' ? 'on' : ''} onClick={() => set((x) => { x.theme = 'light'; })}>Clair</button>
            </div>
          </div>
          <div class="section mt4">
            <div class="label">Catalogue</div>
            <div class="panel panel-body">
              <Switch on={s.hideDiscontinued} onChange={(v) => set((x) => { x.hideDiscontinued = v; })} label="Masquer les gammes discontinuées" sub="Sauf celles que tu possèdes" />
              <Switch on={s.avoidToxic} onChange={(v) => set((x) => { x.avoidToxic = v; })} label="Éviter les pigments toxiques" sub="Exclus des mélanges et des suggestions d’achat" />
            </div>
          </div>
          <div class="section mt4">
            <div class="label">Mélanges</div>
            <div class="panel panel-body">
              <div class="grid2">
                <Field label="Peintures max"><div class="seg">{([1, 2, 3] as const).map((n) => <button key={n} class={s.maxPaints === n ? 'on' : ''} onClick={() => set((x) => { x.maxPaints = n; })}>{n}</button>)}</div></Field>
                <Field label="Gouttes max"><div class="seg">{[4, 6, 8].map((n) => <button key={n} class={s.maxDrops === n ? 'on' : ''} onClick={() => set((x) => { x.maxDrops = n; })}>{n}</button>)}</div></Field>
              </div>
              <p class="prose mt3" style="font-size:13px">Marques et types utilisés se règlent depuis l’écran de correspondances (icône filtres).</p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

export function BackupScreen() {
  const fileRef = useRef<HTMLInputElement>(null);
  const doExport = async () => {
    const st = getState();
    const keys = st.projects.flatMap((p) => p.photos);
    const payload = JSON.stringify({ app: 'charybde-kolors', exported: new Date().toISOString(), state: st, photos: await exportPhotos(keys) });
    const name = `charybde-kolors-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const r = await Filesystem.writeFile({ path: name, data: payload, directory: Directory.Cache, encoding: Encoding.UTF8 });
        await Share.share({ title: name, url: r.uri });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
        a.download = name; a.click();
      }
      toast('Sauvegarde exportée');
    } catch (e: any) { toast('Export annulé'); }
  };
  const doImport = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'charybde-kolors' || !d.state) throw new Error();
      if (!confirm('Remplacer toutes les données actuelles par cette sauvegarde ?')) return;
      await importPhotos(d.photos || {});
      replaceState(d.state);
      toast('Sauvegarde restaurée');
    } catch { toast('Fichier de sauvegarde invalide'); }
  };
  const st = useStore((x) => x);
  return (
    <>
      <TopBar title="Sauvegarde" backTo="more" />
      <main class="content">
        <div class="page">
          <p class="prose">Tout est stocké sur le téléphone, sans compte ni serveur. Exporte régulièrement un fichier (collection, recettes, projets avec photos, impressions).</p>
          <div class="stat-grid">
            <div class="stat"><div class="label">Peintures</div><div class="v">{Object.keys(st.owned).length}</div></div>
            <div class="stat"><div class="label">Recettes</div><div class="v">{st.recipes.length}</div></div>
            <div class="stat"><div class="label">Projets</div><div class="v">{st.projects.length}</div></div>
          </div>
          <div class="btn-row mt4">
            <button class="btn" onClick={doExport}><HardDriveDownload size={18} />Exporter</button>
            <button class="btn btn-ghost" onClick={() => fileRef.current?.click()}><Upload size={18} />Importer</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
        </div>
      </main>
    </>
  );
}

export function AboutScreen() {
  return (
    <>
      <TopBar title="À propos" backTo="more" />
      <main class="content">
        <div class="page prose">
          <div class="brand mono" style="font-size:22px;font-weight:700;color:rgb(var(--text-primary))">Charybde <span class="accent">Kolors</span></div>
          <div class="label">v{__APP_VERSION__}</div>
          <p>Gestion de peintures pour figurines et d’impression résine. Design dérivé du design system Remora.</p>
          <div class="section mt4"><div class="label">Sources</div>
            <p style="font-size:14px">Catalogue de couleurs : jeu de données « miniature-paints » de Rick Fleuren (licence MIT). Kaleido ColorWorks : références issues du site Gaahleri, couleurs estimées à calibrer.<br />
              Simulation de mélange : spectral.js de Ronald van Wijnen (licence MIT), modèle Kubelka-Munk.<br />
              Polices IBM Plex Sans et JetBrains Mono (SIL OFL), icônes Lucide (ISC).</p>
          </div>
          <div class="section mt4"><div class="label">Limites</div>
            <p style="font-size:14px">Un hex ne capture ni le fini (mat, satiné), ni la transparence, ni la granularité du pigment. Les écrans et les photos décalent aussi les teintes : photographie en lumière du jour, sans filtre, et calibre tes pots les plus utilisés.</p>
          </div>
        </div>
      </main>
    </>
  );
}
