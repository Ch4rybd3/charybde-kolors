import { useEffect, useRef, useState } from 'preact/hooks';
import { ImagePlus, Camera, ZoomIn, ZoomOut, Maximize, Palette, Plus, Trash2, Wand2, Pipette, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Contrast } from 'lucide-preact';
import { TopBar, Empty, Swatch, Sheet, Field } from '../ui';
import { nav, useRoute } from '../router';
import { rgbToHex, hexToRgb, rgbToLab, isHex, inkOn, deltaE2000, type RGB, type Lab } from '../lib/color';
import { setState, toast, uid } from '../lib/store';
import { paint } from '../lib/paints';

// The image survives tab switches: it lives at module level, not in the component.
let IMG: { canvas: HTMLCanvasElement; data: ImageData; w: number; h: number } | null = null;
let VIEW = { s: 1, ox: 0, oy: 0, cx: 0, cy: 0 };
let PICKS: { id: string; hex: string; zone: string }[] = [];
let PALETTE: string[] = [];

async function loadFile(file: File) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const max = 1800;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(url);
  IMG = { canvas, data: ctx.getImageData(0, 0, w, h), w, h };
  VIEW = { s: 1, ox: 0, oy: 0, cx: w / 2, cy: h / 2 };
  PALETTE = [];
}

function sampleAt(x: number, y: number, r: number): RGB {
  if (!IMG) return [0, 0, 0];
  const { data, w, h } = IMG;
  let R = 0, G = 0, B = 0, n = 0;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const px = Math.round(x) + i, py = Math.round(y) + j;
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const o = (py * w + px) * 4;
    R += data.data[o]; G += data.data[o + 1]; B += data.data[o + 2]; n++;
  }
  return n ? [R / n, G / n, B / n] : [0, 0, 0];
}

/** k-means in Lab on a pixel sample → dominant colours, biggest cluster first. */
function extractPalette(k = 6): string[] {
  if (!IMG) return [];
  const { data, w, h } = IMG;
  const pts: { rgb: RGB; lab: Lab }[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 5000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const o = (y * w + x) * 4;
    const rgb: RGB = [data.data[o], data.data[o + 1], data.data[o + 2]];
    pts.push({ rgb, lab: rgbToLab(rgb) });
  }
  // k-means++ seeding
  const cents: Lab[] = [pts[Math.floor(pts.length / 2)].lab];
  while (cents.length < k) {
    let best = pts[0].lab, bd = -1;
    for (let i = 0; i < pts.length; i += 7) {
      const d = Math.min(...cents.map((c) => (c[0] - pts[i].lab[0]) ** 2 + (c[1] - pts[i].lab[1]) ** 2 + (c[2] - pts[i].lab[2]) ** 2));
      if (d > bd) { bd = d; best = pts[i].lab; }
    }
    cents.push(best);
  }
  const assign = new Array(pts.length).fill(0);
  for (let it = 0; it < 12; it++) {
    pts.forEach((p, i) => {
      let bi = 0, bd = Infinity;
      cents.forEach((c, ci) => { const d = (c[0] - p.lab[0]) ** 2 + (c[1] - p.lab[1]) ** 2 + (c[2] - p.lab[2]) ** 2; if (d < bd) { bd = d; bi = ci; } });
      assign[i] = bi;
    });
    cents.forEach((_, ci) => {
      let a = 0, b = 0, c = 0, n = 0;
      pts.forEach((p, i) => { if (assign[i] === ci) { a += p.lab[0]; b += p.lab[1]; c += p.lab[2]; n++; } });
      if (n) cents[ci] = [a / n, b / n, c / n];
    });
  }
  const groups = cents.map((_, ci) => {
    let r = 0, g = 0, b = 0, n = 0;
    pts.forEach((p, i) => { if (assign[i] === ci) { r += p.rgb[0]; g += p.rgb[1]; b += p.rgb[2]; n++; } });
    return { hex: n ? rgbToHex([r / n, g / n, b / n]) : '#000000', n };
  }).filter((g) => g.n > 0).sort((a, b) => b.n - a.n);
  // merge near-duplicates
  const out: string[] = [];
  for (const g of groups) if (!out.some((h) => deltaE2000(rgbToLab(hexToRgb(h)), rgbToLab(hexToRgb(g.hex))) < 4)) out.push(g.hex);
  return out;
}

export function PickerScreen() {
  const route = useRoute();
  const calibrate = route.query.get('calibrate');
  const calPaint = calibrate ? paint(calibrate) : undefined;
  const stageRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const [, redraw] = useState(0);
  const [hasImg, setHasImg] = useState(!!IMG);
  const [radius, setRadius] = useState(1);
  const [touching, setTouching] = useState(false);
  const [gray, setGray] = useState(false);
  const [hexIn, setHexIn] = useState('');
  const [zoneSheet, setZoneSheet] = useState<string | null>(null);
  const [zone, setZone] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; s: number; mx: number; my: number; ox: number; oy: number } | null>(null);

  const cur = IMG ? rgbToHex(sampleAt(VIEW.cx, VIEW.cy, radius)) : '#000000';

  // ── drawing ──────────────────────────────────────────────────────────────
  const dims = () => {
    const cw = stageRef.current?.clientWidth || 360;
    if (!IMG) return { cw, ch: 240, base: 1 };
    const maxH = Math.round(window.innerHeight * 0.52);
    const base = Math.min(cw / IMG.w, maxH / IMG.h);
    return { cw, ch: Math.round(Math.min(maxH, IMG.h * base)), base };
  };
  const clampView = () => {
    if (!IMG) return;
    const { cw, ch, base } = dims();
    const sc = base * VIEW.s;
    const vw = cw / sc, vh = ch / sc;
    VIEW.ox = IMG.w <= vw ? (IMG.w - vw) / 2 : Math.max(0, Math.min(IMG.w - vw, VIEW.ox));
    VIEW.oy = IMG.h <= vh ? (IMG.h - vh) / 2 : Math.max(0, Math.min(IMG.h - vh, VIEW.oy));
    VIEW.cx = Math.max(0, Math.min(IMG.w - 1, VIEW.cx));
    VIEW.cy = Math.max(0, Math.min(IMG.h - 1, VIEW.cy));
  };
  const draw = () => {
    const cv = cvRef.current;
    if (!cv || !IMG) return;
    clampView();
    const { cw, ch, base } = dims();
    const dpr = window.devicePixelRatio || 1;
    cv.width = cw * dpr; cv.height = ch * dpr;
    cv.style.height = ch + 'px';
    const ctx = cv.getContext('2d')!;
    const sc = base * VIEW.s * dpr;
    ctx.imageSmoothingEnabled = VIEW.s < 4;
    ctx.fillStyle = '#05080e';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.filter = gray ? 'grayscale(1)' : 'none';
    ctx.drawImage(IMG.canvas, -VIEW.ox * sc, -VIEW.oy * sc, IMG.w * sc, IMG.h * sc);
    // loupe: 15×15 px around the cursor
    const lc = loupeRef.current;
    if (lc) {
      const N = 15;
      lc.width = N; lc.height = N;
      const l = lc.getContext('2d')!;
      l.imageSmoothingEnabled = false;
      l.filter = gray ? 'grayscale(1)' : 'none';
      l.fillStyle = '#000'; l.fillRect(0, 0, N, N);
      l.drawImage(IMG.canvas, Math.round(VIEW.cx) - 7, Math.round(VIEW.cy) - 7, N, N, 0, 0, N, N);
    }
    redraw((n) => n + 1);
  };
  useEffect(() => { draw(); }, [hasImg, gray, radius]);
  useEffect(() => { const f = () => draw(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);

  const toImg = (clientX: number, clientY: number) => {
    const r = cvRef.current!.getBoundingClientRect();
    const { base } = dims();
    const sc = base * VIEW.s;
    return { x: VIEW.ox + (clientX - r.left) / sc, y: VIEW.oy + (clientY - r.top) / sc };
  };

  // ── gestures: 1 finger = move cursor, 2 fingers = pinch / pan ────────────
  const onDown = (e: PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: VIEW.s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ox: VIEW.ox, oy: VIEW.oy };
      setTouching(false);
    } else {
      setTouching(true);
      const p = toImg(e.clientX, e.clientY);
      VIEW.cx = p.x; VIEW.cy = p.y; draw();
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const P = pinch.current;
      const r = cvRef.current!.getBoundingClientRect();
      const { base } = dims();
      const s0 = base * P.s;
      const anchorX = P.ox + (P.mx - r.left) / s0, anchorY = P.oy + (P.my - r.top) / s0;
      VIEW.s = Math.max(1, Math.min(24, P.s * (d / P.d)));
      const s1 = base * VIEW.s;
      VIEW.ox = anchorX - (mx - r.left) / s1;
      VIEW.oy = anchorY - (my - r.top) / s1;
      draw();
    } else if (pointers.current.size === 1) {
      const p = toImg(e.clientX, e.clientY);
      VIEW.cx = p.x; VIEW.cy = p.y; draw();
    }
  };
  const onUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) setTouching(false);
  };
  const zoom = (f: number) => {
    const { cw, ch, base } = dims();
    const c0 = base * VIEW.s;
    VIEW.s = Math.max(1, Math.min(24, VIEW.s * f));
    const c1 = base * VIEW.s;
    // keep the cursor centred while zooming
    VIEW.ox = VIEW.cx - cw / 2 / c1; VIEW.oy = VIEW.cy - ch / 2 / c1;
    if (f < 1 && VIEW.s === 1) { VIEW.ox = 0; VIEW.oy = 0; }
    void c0; draw();
  };
  const nudge = (dx: number, dy: number) => { VIEW.cx += dx; VIEW.cy += dy; draw(); };

  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    try { await loadFile(f); setHasImg(true); setTimeout(draw, 0); }
    catch { toast('Image illisible'); }
  };

  // screen position of the cursor, for the crosshair and loupe placement
  let cross = { x: 0, y: 0 }, loupeLeft = true;
  if (IMG && cvRef.current) {
    const { cw, base } = dims();
    const sc = base * VIEW.s;
    cross = { x: (VIEW.cx - VIEW.ox) * sc, y: (VIEW.cy - VIEW.oy) * sc };
    loupeLeft = cross.x > cw / 2;
  }

  const addPick = (hex: string) => { setZone(''); setZoneSheet(hex); };
  const confirmPick = () => {
    PICKS = [{ id: uid(), hex: zoneSheet!, zone: zone.trim() }, ...PICKS].slice(0, 30);
    setZoneSheet(null);
    toast('Couleur ajoutée au relevé');
  };

  const applyCalibration = () => {
    if (!calPaint) return;
    setState((s) => { s.overrides[calPaint.id] = cur; });
    toast(`${calPaint.n} recalibrée : ${cur}`);
    nav('lib/p/' + encodeURIComponent(calPaint.id), true);
  };

  const L = rgbToLab(hexToRgb(cur));

  return (
    <>
      <TopBar title={calPaint ? `Calibrer · ${calPaint.n}` : undefined} backTo={calPaint ? 'lib' : undefined}>
        <button class="icon-btn" aria-label="Galerie" onClick={() => fileRef.current?.click()}><ImagePlus size={20} /></button>
        <button class="icon-btn" aria-label="Appareil photo" onClick={() => camRef.current?.click()}><Camera size={20} /></button>
      </TopBar>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <main class="content">
        <div class="page">
          {calPaint ? (
            <div class="panel panel-body mt2" style="margin-bottom:12px">
              <div class="prose" style="font-size:14px">Photographie un nuancier ou une goutte séchée de <b>{calPaint.n}</b> en lumière neutre, vise la zone et applique.</div>
            </div>
          ) : null}

          {!hasImg ? (
            <div class="panel">
              <Empty icon={Pipette} title="Choisis une image" text="Photo de référence, concept art, figurine peinte… Vise une couleur, on te trouve la peinture ou le mélange.">
                <div class="btn-row" style="max-width:320px;margin:0 auto">
                  <button class="btn" onClick={() => fileRef.current?.click()}><ImagePlus size={18} />Galerie</button>
                  <button class="btn btn-ghost" onClick={() => camRef.current?.click()}><Camera size={18} />Photo</button>
                </div>
              </Empty>
            </div>
          ) : (
            <>
              <div class="stage" ref={stageRef} onPointerDown={onDown as any} onPointerMove={onMove as any} onPointerUp={onUp as any} onPointerCancel={onUp as any}>
                <canvas ref={cvRef} />
                <div class="crosshair" style={{ left: cross.x + 'px', top: cross.y + 'px' }}><i /></div>
                <div class="loupe" style={{ top: '8px', [loupeLeft ? 'left' : 'right']: '8px', opacity: touching || VIEW.s > 1 ? 1 : 0.9 } as any}>
                  <canvas ref={loupeRef} />
                  <svg viewBox="0 0 15 15" style="position:absolute;inset:0;width:100%;height:100%">
                    <rect x={7 - radius} y={7 - radius} width={radius * 2 + 1} height={radius * 2 + 1} fill="none" stroke="#fff" stroke-width="0.12" />
                    <rect x={7 - radius} y={7 - radius} width={radius * 2 + 1} height={radius * 2 + 1} fill="none" stroke="#000" stroke-width="0.06" stroke-dasharray="0.3 0.3" />
                  </svg>
                  <div class="hexlbl">{cur}</div>
                </div>
                <div class="stage-tools" onPointerDown={(e) => e.stopPropagation()}>
                  <button class="icon-btn" aria-label="Zoom avant" onClick={() => zoom(1.6)}><ZoomIn size={18} /></button>
                  <button class="icon-btn" aria-label="Zoom arrière" onClick={() => zoom(1 / 1.6)}><ZoomOut size={18} /></button>
                  <button class="icon-btn" aria-label="Ajuster" onClick={() => { VIEW.s = 1; draw(); }}><Maximize size={18} /></button>
                  <button class={`icon-btn ${gray ? 'on' : ''}`} aria-label="Valeurs (niveaux de gris)" onClick={() => setGray(!gray)}><Contrast size={18} /></button>
                </div>
              </div>

              <div class="gap2 mt2" style="justify-content:space-between">
                <div class="seg" style="flex:1;max-width:220px">
                  {[0, 1, 2, 4].map((r) => (
                    <button key={r} class={radius === r ? 'on' : ''} onClick={() => setRadius(r)}>{r * 2 + 1}×{r * 2 + 1}</button>
                  ))}
                </div>
                <div class="gap2" style="gap:0">
                  <button class="icon-btn" aria-label="Gauche" onClick={() => nudge(-1, 0)}><ChevronLeft size={18} /></button>
                  <button class="icon-btn" aria-label="Haut" onClick={() => nudge(0, -1)}><ChevronUp size={18} /></button>
                  <button class="icon-btn" aria-label="Bas" onClick={() => nudge(0, 1)}><ChevronDown size={18} /></button>
                  <button class="icon-btn" aria-label="Droite" onClick={() => nudge(1, 0)}><ChevronRight size={18} /></button>
                </div>
              </div>
              <div class="label mt2">1 doigt : viser · 2 doigts : zoomer / déplacer · moyenne sur la zone</div>

              <div class="panel mt3">
                <div class="panel-body picked">
                  <Swatch hex={cur} size="lg" />
                  <div style="flex:1;min-width:0">
                    <div class="mono" style="font-size:19px;font-weight:600">{cur}</div>
                    <div class="label">L {L[0].toFixed(0)} · a {L[1].toFixed(0)} · b {L[2].toFixed(0)}</div>
                  </div>
                  <button class="icon-btn" aria-label="Ajouter au relevé" onClick={() => addPick(cur)}><Plus size={20} /></button>
                </div>
                <div class="panel-body" style="border-top:1px solid rgb(var(--border-hairline))">
                  {calPaint ? (
                    <button class="btn btn-block" onClick={applyCalibration}>Appliquer {cur} à {calPaint.n}</button>
                  ) : (
                    <button class="btn btn-block" onClick={() => nav('match/' + cur.slice(1))}><Wand2 size={18} />Trouver peintures & mélanges</button>
                  )}
                </div>
              </div>

              {!calPaint ? (
                <div class="section mt4">
                  <div class="label">Palette de l’image</div>
                  {PALETTE.length ? (
                    <div class="palette">
                      {PALETTE.map((h) => <button key={h} style={{ background: h }} aria-label={h} onClick={() => nav('match/' + h.slice(1))} />)}
                    </div>
                  ) : (
                    <button class="btn btn-ghost btn-block" onClick={() => { PALETTE = extractPalette(6); redraw((n) => n + 1); }}><Palette size={18} />Extraire les couleurs dominantes</button>
                  )}
                </div>
              ) : null}
            </>
          )}

          {!calPaint ? (
            <div class="section mt4">
              <div class="label">Code hex</div>
              <div class="gap2">
                <input class="input mono" placeholder="#7A3B2E" value={hexIn} onInput={(e) => setHexIn((e.target as HTMLInputElement).value)} />
                <button class="btn" disabled={!isHex(hexIn)} onClick={() => nav('match/' + hexIn.trim().replace('#', '').toUpperCase())}>Go</button>
              </div>
            </div>
          ) : null}

          {PICKS.length && !calPaint ? (
            <div class="section mt4">
              <div class="label">Relevé ({PICKS.length})<button class="icon-btn" style="width:28px;height:28px" aria-label="Vider" onClick={() => { PICKS = []; redraw((n) => n + 1); }}><Trash2 size={14} /></button></div>
              <div class="panel rows">
                {PICKS.map((p) => (
                  <button key={p.id} class="row" onClick={() => nav('match/' + p.hex.slice(1) + (p.zone ? '?zone=' + encodeURIComponent(p.zone) : ''))}>
                    <Swatch hex={p.hex} />
                    <div class="main"><div class="name">{p.zone || 'Sans nom'}</div><div class="sub mono">{p.hex}</div></div>
                    <Wand2 size={16} class="muted" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </main>
      {zoneSheet ? (
        <Sheet title="Ajouter au relevé" onClose={() => setZoneSheet(null)}>
          <div class="compare" style="grid-template-columns:1fr"><div style={{ background: zoneSheet, color: inkOn(zoneSheet) }}>{zoneSheet}</div></div>
          <div class="mt3"><Field label="Zone (optionnel)"><input class="input" placeholder="Cape, peau, armure…" value={zone} onInput={(e) => setZone((e.target as HTMLInputElement).value)} /></Field></div>
          <button class="btn btn-block mt3" onClick={confirmPick}>Ajouter</button>
        </Sheet>
      ) : null}
    </>
  );
}
