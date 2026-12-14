import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { ArrowLeft, Check, Search, X, Inbox } from 'lucide-preact';
import { back } from './router';
import { allPaints, BRAND_ORDER, brandName, labOf, paintSub, TYPE_LABEL, HAZARD, type Paint } from './lib/paints';
import { getState, useStore, type Own, type Hazard } from './lib/store';
import { labHue, labChroma, inkOn } from './lib/color';

export function TopBar({ title, backTo, children }: { title?: string; backTo?: string; children?: ComponentChildren }) {
  return (
    <header class="topbar">
      {backTo !== undefined ? (
        <button class="icon-btn" aria-label="Retour" onClick={() => back(backTo)}><ArrowLeft size={20} /></button>
      ) : null}
      {title ? <h1>{title}</h1> : <div class="brand" style="flex:1">Charybde <b>Kolors</b></div>}
      {children}
    </header>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  return (
    <div class="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-label={title}>
        <div class="sheet-grip" />
        <div class="sheet-head">
          <h2 class="title">{title}</h2>
          <button class="icon-btn" aria-label="Fermer" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const OWN_COLOR: Record<Own, string> = {
  owned: 'rgb(var(--accent))', low: 'rgb(var(--severity-medium))', wish: 'rgb(var(--data-2))',
};
export const OWN_LABEL: Record<Own, string> = { owned: 'Possédée', low: 'Presque vide', wish: 'Envie' };

export function Swatch({ hex, size, own, round }: { hex: string; size?: 'sm' | 'lg'; own?: Own; round?: boolean }) {
  return (
    <div class={`swatch ${size || ''} ${round ? 'round' : ''}`} style={{ background: hex }}>
      {own ? <span class="flag" style={{ background: OWN_COLOR[own] }} /> : null}
    </div>
  );
}

export function Switch({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button class="toggle" style="background:none;border:0;width:100%;text-align:left;padding:0" onClick={() => onChange(!on)}>
      <span class="txt">{label}{sub ? <div class="sub muted" style="font-size:12px">{sub}</div> : null}</span>
      <span class={`switch ${on ? 'on' : ''}`} />
    </button>
  );
}

export function Empty({ icon, title, text, children }: { icon?: any; title: string; text?: string; children?: ComponentChildren }) {
  const I = icon || Inbox;
  return (
    <div class="empty">
      <I size={32} strokeWidth={1.5} />
      <div style="font-weight:600">{title}</div>
      {text ? <p class="prose" style="font-size:14px">{text}</p> : null}
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ComponentChildren }) {
  return <label class="field"><span class="label">{label}</span>{children}</label>;
}

export function PaintRow({ p, onClick, right, selected }: { p: Paint; onClick?: () => void; right?: ComponentChildren; selected?: boolean }) {
  const own = useStore((s) => s.owned[p.id]?.s);
  return (
    <button class={`row ${selected ? 'selected' : ''}`} onClick={onClick}>
      <Swatch hex={p.h} own={own} />
      <div class="main">
        <div class="name">{p.n}{p.z ? <HazardBadge z={p.z} /> : null}</div>
        <div class="sub">{paintSub(p)}</div>
      </div>
      {right ?? <span class="label">{TYPE_LABEL[p.t]}</span>}
    </button>
  );
}

export function sortByHue(list: Paint[]) {
  return [...list].sort((a, b) => {
    const la = labOf(a), lb = labOf(b);
    const na = labChroma(la) < 8, nb = labChroma(lb) < 8;
    if (na !== nb) return na ? 1 : -1;
    if (na) return lb[0] - la[0];
    return labHue(la) - labHue(lb) || lb[0] - la[0];
  });
}

/** Sheet to pick one paint from the whole catalogue (or owned only). */
export function PaintPickerSheet({ title, onPick, onClose, ownedFirst }: { title: string; onPick: (p: Paint) => void; onClose: () => void; ownedFirst?: boolean }) {
  const [q, setQ] = useState('');
  const [onlyOwned, setOnlyOwned] = useState(!!ownedFirst);
  const owned = getState().owned;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return allPaints().list.filter((p) => (!onlyOwned || owned[p.id]?.s === 'owned' || owned[p.id]?.s === 'low') &&
      (!t || `${p.n} ${p.c || ''} ${brandName(p.b)} ${p.l}`.toLowerCase().includes(t))).slice(0, 120);
  }, [q, onlyOwned]);
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="search"><Search size={16} /><input class="input" placeholder="Nom, code, marque…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} autoFocus /></div>
      <div class="chips mt2">
        <button class={`chip ${onlyOwned ? 'on' : ''}`} onClick={() => setOnlyOwned(!onlyOwned)}>{onlyOwned ? <Check size={12} /> : null}Ma collection</button>
      </div>
      <div class="rows mt2 panel">
        {list.map((p) => <PaintRow key={p.id} p={p} onClick={() => onPick(p)} />)}
        {!list.length ? <Empty title="Aucune peinture" text="Essaie un autre terme ou désactive « Ma collection »." /> : null}
      </div>
    </Sheet>
  );
}

export function BrandChips({ value, onChange, counts }: { value: string[]; onChange: (v: string[]) => void; counts?: Record<string, number> }) {
  const brands = BRAND_ORDER.filter((b) => !counts || counts[b]);
  const all = value.length === 0;
  return (
    <div class="chips scroll">
      <button class={`chip ${all ? 'on' : ''}`} onClick={() => onChange([])}>Toutes</button>
      {brands.map((b) => {
        const on = all || value.includes(b);
        return (
          <button key={b} class={`chip ${on && !all ? 'on' : ''}`} style={all ? '' : on ? '' : 'opacity:.55'}
            onClick={() => {
              if (all) onChange([b]);
              else if (value.includes(b)) onChange(value.filter((x) => x !== b));
              else onChange([...value, b]);
            }}>
            {brandName(b).replace(/ \(.*\)/, '')}{counts ? <span class="muted">{counts[b]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function HexTile({ hex, label }: { hex: string; label: string }) {
  return <div style={{ background: hex, color: inkOn(hex) }}>{label}</div>;
}

export function fmtDate(t: number | string) {
  const d = new Date(t);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function HazardBadge({ z, long }: { z: Hazard; long?: boolean }) {
  const h = HAZARD[z];
  return (
    <span class={`badge ${h.level === 'high' ? 'tone-bad' : 'tone-far'}`} style="margin-left:6px;vertical-align:1px" title={h.label}>
      ⚠ {long ? h.label : h.short}
    </span>
  );
}
