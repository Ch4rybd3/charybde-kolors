import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const native = Capacitor.isNativePlatform();
let n = 1;
const ids = new Map<string, number>();
const webT = new Map<string, any>();

export async function scheduleTimer(key: string, label: string, at: number) {
  if (native) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return;
      const id = n++;
      ids.set(key, id);
      await LocalNotifications.schedule({ notifications: [{ id, title: 'Charybde Kolors', body: `${label} : terminé`, schedule: { at: new Date(at), allowWhileIdle: true } }] });
    } catch { /* plugin unavailable */ }
    return;
  }
  if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* */ } }
  webT.set(key, setTimeout(() => {
    try { if (Notification.permission === 'granted') new Notification('Charybde Kolors', { body: `${label} : terminé` }); } catch { /* */ }
    navigator.vibrate?.([200, 100, 200]);
  }, Math.max(0, at - Date.now())));
}
export async function cancelTimer(key: string) {
  if (native && ids.has(key)) { try { await LocalNotifications.cancel({ notifications: [{ id: ids.get(key)! }] }); } catch { /* */ } }
  clearTimeout(webT.get(key));
}
