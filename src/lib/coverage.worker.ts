import { computeCoverage, type CovPaint } from './coverage';

self.onmessage = (e: MessageEvent<{ id: number; owned: CovPaint[]; cands: CovPaint[] }>) => {
  const { id, owned, cands } = e.data;
  try {
    const res = computeCoverage(owned, cands, (p) => (self as any).postMessage({ id, progress: p }));
    (self as any).postMessage({ id, done: true, res });
  } catch (err: any) {
    (self as any).postMessage({ id, error: String(err?.message || err) });
  }
};
