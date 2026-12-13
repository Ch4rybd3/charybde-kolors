import { useEffect, useRef, useState } from 'preact/hooks';
import { Plus, FolderKanban, Camera, Trash2, Wand2, Printer, X } from 'lucide-preact';
import { TopBar, Empty, Sheet, Field, Swatch, fmtDate } from '../ui';
import { nav, useRoute } from '../router';
import { setState, toast, uid, useStore, STAGES, type Project } from '../lib/store';
import { savePhoto, getPhoto, deletePhoto } from '../lib/photos';

const KINDS = ['Figurine', 'Escouade', 'Armée', 'Buste', 'Diorama', 'Décor', 'Véhicule'];

function Thumb({ k, onClick }: { k: string; onClick?: () => void }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => { getPhoto(k).then(setSrc); }, [k]);
  return src ? <img src={src} onClick={onClick} alt="" /> : <div style="aspect-ratio:1;background:rgb(var(--surface-hover))" />;
}

export function ProjectsScreen() {
  const projects = useStore((s) => s.projects);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<'wip' | 'done' | 'all'>('wip');
  const done = STAGES.length - 1;
  const list = projects.filter((p) => filter === 'all' || (filter === 'done' ? p.stage === done : p.stage < done))
    .sort((a, b) => b.updated - a.updated);
  return (
    <>
      <TopBar title="Projets" />
      <main class="content">
        <div class="page">
          <div class="seg">
            <button class={filter === 'wip' ? 'on' : ''} onClick={() => setFilter('wip')}>En cours</button>
            <button class={filter === 'done' ? 'on' : ''} onClick={() => setFilter('done')}>Terminés</button>
            <button class={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Tous · {projects.length}</button>
          </div>
          <div class="panel rows mt3">
            {list.map((p) => (
              <button key={p.id} class="row" onClick={() => nav('proj/' + p.id)}>
                <div style="width:48px;height:48px;flex:none;border:1px solid rgb(var(--border-strong));overflow:hidden" class="photo-grid">
                  {p.photos[0] ? <Thumb k={p.photos[0]} /> : <div style="display:flex;align-items:center;justify-content:center;height:100%" class="muted"><FolderKanban size={18} /></div>}
                </div>
                <div class="main">
                  <div class="name">{p.name}</div>
                  <div class="sub">{p.kind} · {STAGES[p.stage]}</div>
                  <div class="progress mt2"><i style={{ width: (p.stage / done) * 100 + '%' }} /></div>
                </div>
              </button>
            ))}
            {!list.length ? (
              <Empty icon={FolderKanban} title={projects.length ? 'Rien dans ce filtre' : 'Aucun projet'} text="Suis chaque figurine de l’impression au vernis, avec ses recettes et ses photos.">
                <button class="btn" onClick={() => setCreating(true)}><Plus size={18} />Nouveau projet</button>
              </Empty>
            ) : null}
          </div>
        </div>
      </main>
      {list.length ? <button class="fab" aria-label="Nouveau projet" onClick={() => setCreating(true)}><Plus size={24} /></button> : null}
      {creating ? <NewProjectSheet onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function NewProjectSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState(KINDS[0]);
  const [stage, setStage] = useState(0);
  const create = () => {
    const id = uid();
    const now = Date.now();
    setState((s) => { s.projects.unshift({ id, name: name.trim(), kind, stage, notes: '', photos: [], created: now, updated: now, stageLog: [{ stage, at: now }] }); });
    onClose(); nav('proj/' + id);
  };
  return (
    <Sheet title="Nouveau projet" onClose={onClose}>
      <Field label="Nom"><input class="input" value={name} placeholder="Capitaine Primaris, Nurgle Rot Fly…" onInput={(e) => setName((e.target as HTMLInputElement).value)} /></Field>
      <div class="grid2 mt3">
        <Field label="Type"><select class="input" value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Étape de départ"><select class="input" value={stage} onChange={(e) => setStage(+(e.target as HTMLSelectElement).value)}>{STAGES.map((s, i) => <option key={s} value={i}>{s}</option>)}</select></Field>
      </div>
      <button class="btn btn-block mt4" disabled={!name.trim()} onClick={create}>Créer</button>
    </Sheet>
  );
}

export function ProjectDetailScreen() {
  const { parts } = useRoute();
  const id = parts[1];
  const p = useStore((s) => s.projects.find((x) => x.id === id));
  const recipes = useStore((s) => s.recipes.filter((r) => r.projectId === id));
  const prints = useStore((s) => s.prints.filter((r) => r.projectId === id));
  const fileRef = useRef<HTMLInputElement>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const [viewSrc, setViewSrc] = useState<string>();
  useEffect(() => { if (viewer) getPhoto(viewer).then(setViewSrc); else setViewSrc(undefined); }, [viewer]);

  if (!p) return (<><TopBar title="Projet" backTo="proj" /><main class="content"><Empty title="Projet introuvable" /></main></>);
  const upd = (fn: (x: Project) => void) => setState((s) => { const x = s.projects.find((y) => y.id === id); if (x) { fn(x); x.updated = Date.now(); } });

  const addPhotos = async (e: Event) => {
    const files = [...((e.target as HTMLInputElement).files || [])];
    (e.target as HTMLInputElement).value = '';
    for (const f of files) {
      try { const k = await savePhoto(f); upd((x) => { x.photos.push(k); }); } catch { toast('Photo illisible'); }
    }
  };

  return (
    <>
      <TopBar title={p.name} backTo="proj" />
      <main class="content">
        <div class="page">
          <div class="grid2">
            <Field label="Nom"><input class="input" value={p.name} onInput={(e) => upd((x) => { x.name = (e.target as HTMLInputElement).value; })} /></Field>
            <Field label="Type"><select class="input" value={p.kind} onChange={(e) => upd((x) => { x.kind = (e.target as HTMLSelectElement).value; })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          </div>

          <div class="section mt4">
            <div class="label">Avancement · {STAGES[p.stage]}</div>
            <div class="stages">
              {STAGES.map((s, i) => (
                <button key={s} class={i === p.stage ? 'cur' : i < p.stage ? 'done' : ''} onClick={() => upd((x) => { x.stage = i; x.stageLog.push({ stage: i, at: Date.now() }); })}>{s}</button>
              ))}
            </div>
          </div>

          <div class="section mt4">
            <div class="label">Photos · {p.photos.length}</div>
            <div class="photo-grid">
              {p.photos.map((k) => <Thumb key={k} k={k} onClick={() => setViewer(k)} />)}
              <button aria-label="Ajouter des photos" onClick={() => fileRef.current?.click()}><Camera size={22} /></button>
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addPhotos} />
          </div>

          <div class="section mt4">
            <div class="label">Recettes de couleurs · {recipes.length}</div>
            <div class="panel rows">
              {recipes.map((r) => (
                <button key={r.id} class="row" onClick={() => nav('more/recipe/' + r.id)}>
                  <Swatch hex={r.hex} />
                  <div class="main"><div class="name">{r.name}</div><div class="sub">{r.items.length} peinture(s) · ΔE {r.de.toFixed(1)}</div></div>
                </button>
              ))}
              <button class="row" onClick={() => nav('pick')}><span class="icon-btn"><Wand2 size={18} /></span><div class="main secondary">Relever une couleur sur une photo</div></button>
            </div>
          </div>

          {prints.length ? (
            <div class="section mt4">
              <div class="label">Impressions liées</div>
              <div class="panel rows">
                {prints.map((r) => (
                  <div key={r.id} class="row"><Printer size={18} class={r.ok ? 'accent' : 'tone-bad'} /><div class="main"><div class="name">{r.name}</div><div class="sub">{fmtDate(r.date)} · {r.ml} ml · {r.ok ? 'Réussie' : 'Échec'}</div></div></div>
                ))}
              </div>
            </div>
          ) : null}

          <div class="section mt4">
            <div class="label">Notes</div>
            <textarea class="input" placeholder="Schéma de couleurs, idées de socle, techniques à tester…" value={p.notes} onInput={(e) => upd((x) => { x.notes = (e.target as HTMLTextAreaElement).value; })} />
          </div>

          <div class="section mt4">
            <div class="label">Historique</div>
            <div class="kv">
              <dt>Créé</dt><dd>{fmtDate(p.created)}</dd>
              {p.stageLog.slice(-6).reverse().map((l, i) => [<dt key={'d' + i}>{fmtDate(l.at)}</dt>, <dd key={'v' + i}>{STAGES[l.stage]}</dd>])}
            </div>
          </div>

          <button class="btn btn-danger btn-block mt4" onClick={() => {
            if (!confirm('Supprimer ce projet et ses photos ?')) return;
            p.photos.forEach((k) => deletePhoto(k));
            setState((s) => { s.projects = s.projects.filter((x) => x.id !== id); s.recipes.forEach((r) => { if (r.projectId === id) r.projectId = undefined; }); });
            nav('proj', true);
          }}><Trash2 size={16} />Supprimer le projet</button>
        </div>
      </main>
      {viewer ? (
        <div class="scrim" style="align-items:center;justify-content:center;flex-direction:column" onClick={() => setViewer(null)}>
          {viewSrc ? <img src={viewSrc} style="max-width:100%;max-height:80%" alt="" /> : null}
          <div class="btn-row mt3" onClick={(e) => e.stopPropagation()}>
            <button class="btn btn-ghost" onClick={() => setViewer(null)}><X size={16} />Fermer</button>
            <button class="btn btn-danger" onClick={() => { const k = viewer; deletePhoto(k); upd((x) => { x.photos = x.photos.filter((y) => y !== k); }); setViewer(null); }}><Trash2 size={16} />Supprimer</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
