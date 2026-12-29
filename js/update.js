// Sucht nach neuen Versionen der installierten App. Die Website braucht das nicht, sie ist immer aktuell.
import { store, t } from './util.js';
export const VERSION = '1.12';
const BASE = 'https://pawn-up.github.io/';
export const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** Liefert die neuere Version, null wenn alles aktuell ist, und wirft ohne Internet. */
export async function check() {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(BASE + 'version.json?t=' + Date.now(), { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const v = (await r.json())[window.Android ? 'android' : 'ios']; store.set('upcheck', Date.now()); return v && newer(v.version, VERSION) ? v : null;
  } finally { clearTimeout(timer); }
}
export const due = () => Date.now() - store.get('upcheck', 0) > 12 * 36e5;
/** Android lädt und installiert selbst, auf iPhone und iPad übernimmt das Feather. */
export function install(v, show) {
  if (!window.Android) { location.href = 'feather://source/' + BASE + 'feather.json'; return; }
  window.pawnupUpdate = (state, n) => show(state === 'load' ? t(`Lädt … ${n} %`, `Downloading … ${n}%`) : state === 'ready' ? t('Geladen und geprüft. Bestätige jetzt die Installation.', 'Downloaded and verified. Now confirm the installation.') : state === 'hash' ? t('Die Datei war beschädigt und wurde gelöscht. Versuch es noch einmal.', 'The file was damaged and has been deleted. Please try again.') : state === 'cancel' ? t('Nicht installiert', 'Not installed') : t('Der Download hat nicht geklappt. Prüfe dein Internet.', 'The download failed. Check your connection.'), state !== 'load' && state !== 'ready');
  show(t('Lädt …', 'Downloading …'), false); Android.update(v.version, v.sha256);
}
