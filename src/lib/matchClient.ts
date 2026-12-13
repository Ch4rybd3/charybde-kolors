import type { Cand, MixResult, SearchOpts } from './mixer';
import Worker from './mix.worker?worker';

let w: Worker | null = null;
let seq = 0;

export function runSearch(target: string, cands: Cand[], opts: SearchOpts, onProgress: (p: number) => void) {
  // a new search supersedes the previous one: restart the worker
  if (w) w.terminate();
  w = new Worker();
  const id = ++seq;
  return new Promise<{ singles: MixResult[]; mixes: MixResult[] }>((resolve, reject) => {
    w!.onmessage = (e) => {
      const d = e.data;
      if (d.id !== id) return;
      if (d.progress !== undefined) onProgress(d.progress);
      else if (d.done) resolve(d.res);
      else if (d.error) reject(new Error(d.error));
    };
    w!.postMessage({ id, target, cands, opts });
  });
}
