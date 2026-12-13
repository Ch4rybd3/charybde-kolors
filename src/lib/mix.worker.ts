import { search, type Cand, type SearchOpts } from './mixer';

self.onmessage = (e: MessageEvent<{ id: number; target: string; cands: Cand[]; opts: SearchOpts }>) => {
  const { id, target, cands, opts } = e.data;
  try {
    const res = search(target, cands, opts, (p) => (self as any).postMessage({ id, progress: p }));
    (self as any).postMessage({ id, done: true, res });
  } catch (err: any) {
    (self as any).postMessage({ id, error: String(err?.message || err) });
  }
};
