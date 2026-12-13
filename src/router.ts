import { useEffect, useState } from 'preact/hooks';

export function parseHash() {
  const h = location.hash.replace(/^#\/?/, '') || 'pick';
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs || '') };
}
export function useRoute() {
  const [r, setR] = useState(parseHash());
  useEffect(() => {
    const f = () => setR(parseHash());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}
export function nav(path: string, replace = false) {
  const h = '#/' + path.replace(/^\/?/, '');
  if (replace) location.replace(h);
  else location.hash = h;
}
export function back(fallback = 'pick') {
  if (history.length > 1 && sessionStorage.getItem('ck-nav')) history.back();
  else nav(fallback, true);
}
// remember that in-app navigation happened, so back() can rely on history
addEventListener('hashchange', () => sessionStorage.setItem('ck-nav', '1'));
