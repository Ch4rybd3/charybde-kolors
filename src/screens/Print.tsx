import { useEffect, useState } from 'preact/hooks';
import { Plus, Printer, FlaskConical, SlidersHorizontal, Timer as TimerIcon, Thermometer, X, Check, AlertTriangle } from 'lucide-preact';
import { TopBar, Empty, Sheet, Field, fmtDate } from '../ui';
import { setState, toast, uid, useStore, type Print, type Resin, type Profile } from '../lib/store';
import { scheduleTimer, cancelTimer } from '../lib/notify';

type Tab = 'log' | 'resins' | 'profiles' | 'timers';
let TAB: Tab = 'log';

export const FAIL_CAUSES = ['Décollement du plateau', 'Supports cassés', 'Délamination', 'FEP percé / abîmé', 'Sous-exposition', 'Sur-exposition', 'Résine trop froide', 'Fichier / slicing', 'Coupure / plantage', 'Autre'];

const num = (e: Event) => parseFloat((e.target as HTMLInputElement).value.replace(',', '.')) || 0;
const val = (e: Event) => (e.target as HTMLInputElement).value;

export function PrintScreen() {
  const [tab, setTab] = useState<Tab>(TAB);
  const go = (t: Tab) => { TAB = t; setTab(t); };
  const [sheet, setSheet] = useState<null | { kind: 'print' | 'resin' | 'profile'; id?: string }>(null);
  const prints = useStore((s) => s.prints);
  const resins = useStore((s) => s.resins);
  const profiles = useStore((s) => s.profiles);

  const okN = prints.filter((p) => p.ok).length;
  const ml = prints.reduce((s, p) => s + (p.ml || 0), 0);
  const cost = prints.reduce((s, p) => {
    const r = resins.find((x) => x.id === p.resinId);
    return s + (r?.price && r.total ? (r.price / r.total) * p.ml : 0);
  }, 0);

  return (
    <>
      <TopBar title="Impression 3D" />
      <main class="content">
        <div class="page">
          <div class="seg">
            <button class={tab === 'log' ? 'on' : ''} onClick={() => go('log')}>Journal</button>
            <button class={tab === 'resins' ? 'on' : ''} onClick={() => go('resins')}>Résines</button>
            <button class={tab === 'profiles' ? 'on' : ''} onClick={() => go('profiles')}>Profils</button>
            <button class={tab === 'timers' ? 'on' : ''} onClick={() => go('timers')}>Minuteurs</button>
          </div>

          {tab === 'log' ? (
            <>
              <div class="stat-grid mt3">
                <div class="stat"><div class="label">Impressions</div><div class="v">{prints.length}</div></div>
                <div class="stat"><div class="label">Réussite</div><div class={`v ${prints.length && okN / prints.length < 0.7 ? 'tone-far' : ''}`}>{prints.length ? Math.round((okN / prints.length) * 100) : 0}%</div></div>
                <div class="stat"><div class="label">Résine</div><div class="v">{ml >= 1000 ? (ml / 1000).toFixed(1) + ' L' : Math.round(ml) + ' ml'}</div>{cost ? <div class="label">≈ {cost.toFixed(2)} €</div> : null}</div>
              </div>
              <FailureBreakdown prints={prints} />
              <div class="panel rows mt3">
                {[...prints].sort((a, b) => b.date.localeCompare(a.date)).map((p) => {
                  const r = resins.find((x) => x.id === p.resinId);
                  return (
                    <button key={p.id} class="row" onClick={() => setSheet({ kind: 'print', id: p.id })}>
                      <span class={p.ok ? 'accent' : 'tone-bad'}>{p.ok ? <Check size={18} /> : <X size={18} />}</span>
                      <div class="main">
                        <div class="name">{p.name || 'Impression'}</div>
                        <div class="sub">{fmtDate(p.date)} · {p.ml} ml{r ? ' · ' + r.name : ''}{p.minutes ? ` · ${Math.floor(p.minutes / 60)}h${String(p.minutes % 60).padStart(2, '0')}` : ''}{!p.ok && p.cause ? ' · ' + p.cause : ''}</div>
                      </div>
                      {p.temp !== undefined && p.temp < 20 ? <Thermometer size={16} class="tone-mid" /> : null}
                    </button>
                  );
                })}
                {!prints.length ? <Empty icon={Printer} title="Aucune impression" text="Note chaque impression : résine, profil, température, résultat. Tu verras vite ce qui fait échouer.">
                  <button class="btn" onClick={() => setSheet({ kind: 'print' })}><Plus size={18} />Noter une impression</button></Empty> : null}
              </div>
            </>
          ) : null}

          {tab === 'resins' ? (
            <div class="panel rows mt3">
              {resins.map((r) => {
                const pct = r.total ? r.left / r.total : 0;
                return (
                  <button key={r.id} class="row" onClick={() => setSheet({ kind: 'resin', id: r.id })}>
                    <div class="swatch" style={{ background: r.color || '#888' }} />
                    <div class="main">
                      <div class="name">{r.name}</div>
                      <div class="sub">{r.brand} · {Math.round(r.left)} / {r.total} ml{r.price ? ` · ${(r.price / r.total * 1000).toFixed(0)} €/L` : ''}</div>
                      <div class="progress mt2"><i style={{ width: pct * 100 + '%', background: pct < 0.15 ? 'rgb(var(--severity-high))' : undefined }} /></div>
                    </div>
                    {pct < 0.15 ? <span class="badge tone-far">bas</span> : null}
                  </button>
                );
              })}
              {!resins.length ? <Empty icon={FlaskConical} title="Aucune résine" text="Suis le stock restant : il se décompte à chaque impression notée.">
                <button class="btn" onClick={() => setSheet({ kind: 'resin' })}><Plus size={18} />Ajouter une résine</button></Empty> : null}
            </div>
          ) : null}

          {tab === 'profiles' ? (
            <div class="panel rows mt3">
              {profiles.map((p) => {
                const r = resins.find((x) => x.id === p.resinId);
                return (
                  <button key={p.id} class="row" onClick={() => setSheet({ kind: 'profile', id: p.id })}>
                    <SlidersHorizontal size={18} class="muted" />
                    <div class="main">
                      <div class="name">{p.printer}{r ? ' · ' + r.name : ''}</div>
                      <div class="sub mono">{p.layer} µm · {p.exposure}s · fond {p.bottomExposure}s × {p.bottomLayers}</div>
                    </div>
                  </button>
                );
              })}
              {!profiles.length ? <Empty icon={SlidersHorizontal} title="Aucun profil" text="Garde tes réglages d’exposition validés par imprimante et par résine.">
                <button class="btn" onClick={() => setSheet({ kind: 'profile' })}><Plus size={18} />Nouveau profil</button></Empty> : null}
            </div>
          ) : null}

          {tab === 'timers' ? <Timers /> : null}
        </div>
      </main>
      {tab !== 'timers' && ((tab === 'log' && prints.length) || (tab === 'resins' && resins.length) || (tab === 'profiles' && profiles.length)) ? (
        <button class="fab" aria-label="Ajouter" onClick={() => setSheet({ kind: tab === 'log' ? 'print' : tab === 'resins' ? 'resin' : 'profile' })}><Plus size={24} /></button>
      ) : null}
      {sheet?.kind === 'print' ? <PrintSheet id={sheet.id} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'resin' ? <ResinSheet id={sheet.id} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'profile' ? <ProfileSheet id={sheet.id} onClose={() => setSheet(null)} /> : null}
    </>
  );
}

function FailureBreakdown({ prints }: { prints: Print[] }) {
  const fails = prints.filter((p) => !p.ok);
  if (fails.length < 2) return null;
  const by: Record<string, number> = {};
  fails.forEach((p) => { by[p.cause || 'Autre'] = (by[p.cause || 'Autre'] || 0) + 1; });
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const cold = fails.filter((p) => p.temp !== undefined && p.temp < 20).length;
  return (
    <div class="panel mt3">
      <div class="panel-head"><span class="label">Causes d’échec</span></div>
      <div class="panel-body">
        {rows.map(([c, n]) => (
          <div key={c} class="gap2" style="margin-bottom:6px">
            <span style="flex:1;font-size:13px">{c}</span>
            <div style="width:40%;height:6px;background:rgb(var(--border-hairline))"><div style={{ width: (n / fails.length) * 100 + '%', height: '100%', background: 'rgb(var(--severity-high))' }} /></div>
            <span class="mono" style="width:20px;text-align:right">{n}</span>
          </div>
        ))}
        {cold ? <div class="gap2 tone-mid mt2" style="font-size:12px"><Thermometer size={14} />{cold} échec(s) sous 20 °C : réchauffe la résine et la pièce avant d’imprimer.</div> : null}
      </div>
    </div>
  );
}

function PrintSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const resins = useStore((s) => s.resins);
  const profiles = useStore((s) => s.profiles);
  const projects = useStore((s) => s.projects);
  const existing = useStore((s) => s.prints.find((p) => p.id === id));
  const [p, setP] = useState<Print>(existing || {
    id: uid(), date: new Date().toISOString().slice(0, 10), name: '', ml: 0, minutes: 0, ok: true,
    resinId: resins[0]?.id, profileId: profiles.find((x) => x.resinId === resins[0]?.id)?.id,
  });
  const u = (patch: Partial<Print>) => setP({ ...p, ...patch });
  const save = () => {
    setState((s) => {
      const prev = s.prints.find((x) => x.id === p.id);
      // resin stock follows the logged volume
      if (prev?.resinId) { const r = s.resins.find((x) => x.id === prev.resinId); if (r) r.left = Math.min(r.total, r.left + (prev.ml || 0)); }
      if (p.resinId) { const r = s.resins.find((x) => x.id === p.resinId); if (r) r.left = Math.max(0, r.left - (p.ml || 0)); }
      if (prev) Object.assign(prev, p); else s.prints.push(p);
    });
    toast(existing ? 'Impression mise à jour' : 'Impression notée');
    onClose();
  };
  return (
    <Sheet title={existing ? 'Impression' : 'Noter une impression'} onClose={onClose}>
      <div class="seg">
        <button class={p.ok ? 'on' : ''} onClick={() => u({ ok: true, cause: undefined })}>Réussie</button>
        <button class={!p.ok ? 'on' : ''} onClick={() => u({ ok: false, cause: p.cause || FAIL_CAUSES[0] })}>Échec</button>
      </div>
      {!p.ok ? <div class="field mt3"><span class="label">Cause</span><select class="input" value={p.cause} onChange={(e) => u({ cause: val(e) })}>{FAIL_CAUSES.map((c) => <option key={c}>{c}</option>)}</select></div> : null}
      <div class="mt3"><Field label="Pièce / fichier"><input class="input" value={p.name} placeholder="Escouade intercessor plateau 1" onInput={(e) => u({ name: val(e) })} /></Field></div>
      <div class="grid2 mt3">
        <Field label="Date"><input class="input" type="date" value={p.date} onInput={(e) => u({ date: val(e) })} /></Field>
        <Field label="Température °C"><input class="input" inputMode="decimal" value={p.temp ?? ''} onInput={(e) => u({ temp: val(e) === '' ? undefined : num(e) })} /></Field>
        <Field label="Résine (ml)"><input class="input" inputMode="decimal" value={p.ml || ''} onInput={(e) => u({ ml: num(e) })} /></Field>
        <Field label="Durée (min)"><input class="input" inputMode="numeric" value={p.minutes || ''} onInput={(e) => u({ minutes: Math.round(num(e)) })} /></Field>
      </div>
      {p.temp !== undefined && p.temp < 20 ? <div class="gap2 tone-mid mt2" style="font-size:12px"><AlertTriangle size={14} />Sous 20 °C la résine s’épaissit : adhérence et détails en pâtissent.</div> : null}
      <div class="grid2 mt3">
        <Field label="Résine"><select class="input" value={p.resinId || ''} onChange={(e) => u({ resinId: val(e) || undefined })}><option value="">—</option>{resins.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <Field label="Profil"><select class="input" value={p.profileId || ''} onChange={(e) => u({ profileId: val(e) || undefined })}><option value="">—</option>{profiles.map((r) => <option key={r.id} value={r.id}>{r.printer} {r.exposure}s</option>)}</select></Field>
      </div>
      {projects.length ? <div class="field mt3"><span class="label">Projet</span><select class="input" value={p.projectId || ''} onChange={(e) => u({ projectId: val(e) || undefined })}><option value="">—</option>{projects.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div> : null}
      <div class="field mt3"><span class="label">Notes</span><textarea class="input" value={p.notes || ''} onInput={(e) => u({ notes: val(e) })} /></div>
      <div class="btn-row mt4">
        <button class="btn" onClick={save}>Enregistrer</button>
        {existing ? <button class="btn btn-danger" onClick={() => { setState((s) => { const r = s.resins.find((x) => x.id === existing.resinId); if (r) r.left = Math.min(r.total, r.left + existing.ml); s.prints = s.prints.filter((x) => x.id !== id); }); onClose(); }}>Supprimer</button> : null}
      </div>
    </Sheet>
  );
}

function ResinSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const existing = useStore((s) => s.resins.find((p) => p.id === id));
  const [r, setR] = useState<Resin>(existing || { id: uid(), brand: '', name: '', color: '#8A9099', total: 1000, left: 1000 });
  const u = (patch: Partial<Resin>) => setR({ ...r, ...patch });
  return (
    <Sheet title={existing ? 'Résine' : 'Nouvelle résine'} onClose={onClose}>
      <div class="grid2">
        <Field label="Marque"><input class="input" value={r.brand} placeholder="Elegoo, Anycubic, Siraya…" onInput={(e) => u({ brand: val(e) })} /></Field>
        <Field label="Nom"><input class="input" value={r.name} placeholder="ABS-Like Grey" onInput={(e) => u({ name: val(e) })} /></Field>
        <Field label="Contenance (ml)"><input class="input" inputMode="numeric" value={r.total} onInput={(e) => u({ total: num(e) })} /></Field>
        <Field label="Reste (ml)"><input class="input" inputMode="numeric" value={Math.round(r.left)} onInput={(e) => u({ left: num(e) })} /></Field>
        <Field label="Prix (€)"><input class="input" inputMode="decimal" value={r.price ?? ''} onInput={(e) => u({ price: num(e) || undefined })} /></Field>
        <Field label="Ouverte le"><input class="input" type="date" value={r.opened || ''} onInput={(e) => u({ opened: val(e) })} /></Field>
      </div>
      <div class="field mt3"><span class="label">Teinte</span><input type="color" value={r.color} onInput={(e) => u({ color: val(e) })} style="width:100%;height:40px;border:1px solid rgb(var(--border-strong));background:none;padding:0" /></div>
      <div class="btn-row mt4">
        <button class="btn" disabled={!r.name.trim()} onClick={() => { setState((s) => { const i = s.resins.findIndex((x) => x.id === r.id); if (i >= 0) s.resins[i] = r; else s.resins.push(r); }); onClose(); }}>Enregistrer</button>
        {existing ? <button class="btn btn-danger" onClick={() => { setState((s) => { s.resins = s.resins.filter((x) => x.id !== id); }); onClose(); }}>Supprimer</button> : null}
      </div>
    </Sheet>
  );
}

function ProfileSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const resins = useStore((s) => s.resins);
  const existing = useStore((s) => s.profiles.find((p) => p.id === id));
  const [p, setP] = useState<Profile>(existing || { id: uid(), printer: '', resinId: resins[0]?.id || '', layer: 50, exposure: 2.5, bottomExposure: 30, bottomLayers: 5, lift: 60 });
  const u = (patch: Partial<Profile>) => setP({ ...p, ...patch });
  return (
    <Sheet title={existing ? 'Profil d’exposition' : 'Nouveau profil'} onClose={onClose}>
      <div class="grid2">
        <Field label="Imprimante"><input class="input" value={p.printer} placeholder="Modèle" onInput={(e) => u({ printer: val(e) })} /></Field>
        <Field label="Résine"><select class="input" value={p.resinId} onChange={(e) => u({ resinId: val(e) })}><option value="">—</option>{resins.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <Field label="Couche (µm)"><input class="input" inputMode="numeric" value={p.layer} onInput={(e) => u({ layer: num(e) })} /></Field>
        <Field label="Exposition (s)"><input class="input" inputMode="decimal" value={p.exposure} onInput={(e) => u({ exposure: num(e) })} /></Field>
        <Field label="Expo. fond (s)"><input class="input" inputMode="decimal" value={p.bottomExposure} onInput={(e) => u({ bottomExposure: num(e) })} /></Field>
        <Field label="Couches de fond"><input class="input" inputMode="numeric" value={p.bottomLayers} onInput={(e) => u({ bottomLayers: num(e) })} /></Field>
        <Field label="Levée (mm/min)"><input class="input" inputMode="numeric" value={p.lift} onInput={(e) => u({ lift: num(e) })} /></Field>
        <Field label="Pause UV off (s)"><input class="input" inputMode="decimal" value={p.offDelay ?? ''} onInput={(e) => u({ offDelay: num(e) || undefined })} /></Field>
      </div>
      <div class="field mt3"><span class="label">Notes</span><textarea class="input" value={p.notes || ''} placeholder="Résultat du test d’exposition (Cones of Calibration, AmeraLabs…)" onInput={(e) => u({ notes: val(e) })} /></div>
      <div class="btn-row mt4">
        <button class="btn" disabled={!p.printer.trim()} onClick={() => { setState((s) => { const i = s.profiles.findIndex((x) => x.id === p.id); if (i >= 0) s.profiles[i] = p; else s.profiles.push(p); }); onClose(); }}>Enregistrer</button>
        {existing ? <button class="btn btn-danger" onClick={() => { setState((s) => { s.profiles = s.profiles.filter((x) => x.id !== id); }); onClose(); }}>Supprimer</button> : null}
      </div>
    </Sheet>
  );
}

const PRESETS: [string, number][] = [
  ['Lavage IPA', 3], ['Rinçage', 2], ['Séchage pré-cure', 20], ['Cure UV', 4],
  ['Sous-couche', 30], ['Peinture', 15], ['Vernis', 60], ['Contrast', 45],
];

function Timers() {
  const timers = useStore((s) => s.timers);
  const [, tick] = useState(0);
  const [custom, setCustom] = useState('');
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const start = (label: string, min: number) => {
    const t = { id: uid(), label, endsAt: Date.now() + min * 60000, total: min * 60000 };
    setState((s) => { s.timers.push(t); });
    scheduleTimer(t.id, label, t.endsAt);
  };
  const stop = (id: string) => { cancelTimer(id); setState((s) => { s.timers = s.timers.filter((x) => x.id !== id); }); };
  const fmt = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(sec).padStart(2, '0');
  };
  return (
    <>
      {timers.length ? (
        <div class="panel rows mt3">
          {timers.map((t) => {
            const left = t.endsAt - Date.now();
            const done = left <= 0;
            return (
              <div key={t.id} class="row">
                <TimerIcon size={18} class={done ? 'accent' : 'muted'} />
                <div class="main">
                  <div class="name">{t.label}</div>
                  <div class="progress mt2"><i style={{ width: Math.min(100, (1 - left / t.total) * 100) + '%' }} /></div>
                </div>
                <span class={`timer ${done ? 'accent' : ''}`} style="font-size:20px">{done ? 'Fini' : fmt(left)}</span>
                <button class="icon-btn" aria-label="Arrêter" onClick={() => stop(t.id)}><X size={18} /></button>
              </div>
            );
          })}
        </div>
      ) : null}
      <div class="section mt4">
        <div class="label">Démarrer</div>
        <div class="grid2" style="gap:8px">
          {PRESETS.map(([l, m]) => (
            <button key={l} class="btn btn-ghost" style="justify-content:space-between" onClick={() => start(l, m)}><span>{l}</span><span class="mono muted">{m < 60 ? m + ' min' : m / 60 + ' h'}</span></button>
          ))}
        </div>
        <div class="gap2 mt3">
          <input class="input" inputMode="decimal" placeholder="Minutes" value={custom} onInput={(e) => setCustom(val(e))} />
          <button class="btn" disabled={!(parseFloat(custom) > 0)} onClick={() => { start('Minuteur', parseFloat(custom.replace(',', '.'))); setCustom(''); }}>Lancer</button>
        </div>
        <p class="label mt3" style="text-transform:none;letter-spacing:0">Une notification t’avertit à la fin, même app fermée (sur Android).</p>
      </div>
    </>
  );
}
