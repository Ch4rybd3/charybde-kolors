import { get, set, del } from 'idb-keyval';
import { uid } from './store';

const mem = new Map<string, string>();

/** Downscale to ≤1400 px JPEG and store in IndexedDB. Returns the key. */
export async function savePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = url; });
  const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const data = c.toDataURL('image/jpeg', 0.84);
  const key = 'ph:' + uid();
  await set(key, data);
  mem.set(key, data);
  return key;
}
export async function getPhoto(key: string): Promise<string | undefined> {
  if (mem.has(key)) return mem.get(key);
  const d = await get<string>(key);
  if (d) mem.set(key, d);
  return d;
}
export async function deletePhoto(key: string) { mem.delete(key); await del(key); }
export async function exportPhotos(keys: string[]) {
  const out: Record<string, string> = {};
  for (const k of keys) { const d = await getPhoto(k); if (d) out[k] = d; }
  return out;
}
export async function importPhotos(map: Record<string, string>) {
  for (const [k, v] of Object.entries(map)) { await set(k, v); mem.set(k, v); }
}
