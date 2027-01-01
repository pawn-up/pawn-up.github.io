// Freiwilliges Konto: Anmelden mit Google oder E-Mail-Code, Abgleich zwischen Geräten. Ohne Anmeldung geht nichts zum Server.
import { store } from './util.js';
import { pack, unpack, merge, KEYS } from './backup.js';
import { URL_, KEY, SWITCH } from './config.js';

const SHELL = window.Android || window.iOSApp;
const BACK = SHELL ? 'de.pawnup.app://login' : location.origin + location.pathname;
export const enabled = !!(URL_ && KEY);
export const byEmail = () => store.get('mailon', false);
/** Fragt nach, ob die Anmeldung per E-Mail eingeschaltet ist. Liefert true, wenn sich das geändert hat. */
export const askEmail = () => fetch(SWITCH, { cache: 'no-cache' }).then(r => r.json()).then(o => { const was = byEmail(); store.set('mailon', o.email === true); return was !== byEmail(); }).catch(() => false);
export const session = () => enabled ? store.get('session', null) : null;
/** Zeigt der Oberfläche, wie es um den Abgleich steht: 'busy', 'ok', 'offline', 'error', 'out' */
export const state = { sync: '', listen: null, applied: null };
const tell = s => { state.sync = s; state.listen?.(); };

class ApiError extends Error { constructor(status, body) { super(body?.msg || body?.message || body?.error_description || 'HTTP ' + status); this.status = status; this.code = body?.error_code || body?.code || body?.error || ''; } }
export async function call(path, { body, token, method = body ? 'POST' : 'GET' } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(URL_ + path, { method, signal: ctl.signal, headers: { apikey: KEY, ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* kein JSON */ }
    if (!r.ok) throw new ApiError(r.status, data); return data;
  } finally { clearTimeout(timer); }
}
/** Kurzname eines Fehlers, den die Oberfläche übersetzt. */
export const kind = e => !(e instanceof ApiError) ? 'offline' : e.status === 429 || /rate_limit/.test(e.code) ? 'rate' : /otp_expired|invalid_credentials|otp/.test(e.code) ? 'code' : /email_address|validation/.test(e.code) ? 'email' : 'error';

function keep(s) {
  if (!s?.access_token || !s.refresh_token) throw new Error('keine Sitzung');
  const old = session(); store.set('session', { access: s.access_token, refresh: s.refresh_token, until: Date.now() + (s.expires_in || 3600) * 1000, id: s.user?.id || old?.id, email: s.user?.email || old?.email || '' });
}
const drop = () => { store.set('session', null); clearTimeout(timer); };
let renewing = null;
function token(force) {
  const s = session(); if (!s) return Promise.reject(new ApiError(401, null)); if (!force && s.until - 60000 > Date.now()) return Promise.resolve(s.access);
  return renewing ||= call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }).then(n => { if (session()?.id === s.id) keep(n); return n.access_token; }, e => {
    // Nur eine klare Absage des Servers beendet die Anmeldung, ein Funkloch nicht.
    if (e instanceof ApiError && [400, 401, 403].includes(e.status) && session()?.id === s.id) { drop(); tell('out'); } throw e;
  }).finally(() => { renewing = null; });
}
async function db(path, body) {
  try { return await call(path, { body, token: await token() }); } catch (e) { if (e.status !== 401 || !session()) throw e; return call(path, { body, token: await token(true) }); }
}

/* ---------- Anmelden ---------- */
export const sendCode = email => call('/auth/v1/otp', { body: { email: email.trim().toLowerCase(), create_user: true } });
export async function verify(email, code) { keep(await call('/auth/v1/verify', { body: { type: 'email', email: email.trim().toLowerCase(), token: code.replace(/\D/g, '') } })); }
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function google() {
  const v = b64(crypto.getRandomValues(new Uint8Array(48))), s256 = !!crypto.subtle; store.set('pkce', { v, at: Date.now() });
  const q = new URLSearchParams({ provider: 'google', redirect_to: BACK, code_challenge: s256 ? b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))) : v, code_challenge_method: s256 ? 's256' : 'plain', prompt: 'select_account' });
  const url = `${URL_}/auth/v1/authorize?${q}`; if (SHELL) SHELL.login(url); else location.assign(url);
}
/** Rückkehr von Google. Liefert true nach der Anmeldung, false wenn abgebrochen, null wenn es keine Rückkehr war. */
export async function returned(href) {
  let q; try { q = new URL(href).searchParams; } catch { return null; } const p = store.get('pkce', null); if (!q.has('code') && !q.has('error')) return null;
  if (!p || Date.now() - p.at > 9e5) return null; store.set('pkce', null); if (!q.has('code')) return false;
  keep(await call('/auth/v1/token?grant_type=pkce', { body: { auth_code: q.get('code'), code_verifier: p.v } })); return true;
}

/* ---------- Abgleich ---------- */
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
/** Vergleicht zwei Stände so, wie die App sie liest: Ein fehlender und ein leerer Wert sind gleich. */
const same = (a, b) => { const [x, y] = [a, b].map(v => JSON.stringify(canon(unpack(JSON.stringify(v))))); return x === y; };
const local = () => { const { app, version, data } = JSON.parse(pack().text); return { app, version, data }; };
let running = null, applying = false, timer = 0, dirty = false; // dirty: seit dem letzten Hochladen geändert
export function sync() {
  if (!session()) return Promise.resolve(false); clearTimeout(timer); timer = 0;
  return running ||= run().then(ok => { if (ok && dirty && session()) timer = setTimeout(sync, 2500); return ok; }).finally(() => { running = null; });
}
async function run() {
  const id = session().id, before = local(); tell('busy');
  try {
    for (let i = 0; i < 5; i++) {
      const row = (await db('/rest/v1/progress?select=data,revision'))[0]; if (session()?.id !== id) return false;
      if (row) { const d = unpack(JSON.stringify(row.data)); applying = true; try { merge(d, location.hash === '#game'); } finally { applying = false; } }
      dirty = false; const mine = local(); let ok = row && same(mine, row.data);
      ok ||= await db('/rest/v1/rpc/save_progress', { p_data: mine, p_revision: row?.revision || 0 }) > 0; // 0: Ein anderes Gerät war schneller, also noch einmal zusammenführen
      if (session()?.id !== id) return false;
      if (ok) { store.set('synced', Date.now()); tell('ok'); if (!same(before, mine)) state.applied?.(); return true; }
    }
    tell('error'); return false;
  } catch (e) { if (session()) tell(kind(e) === 'offline' ? 'offline' : 'error'); return false; }
}
/** Nach Änderungen kurz warten und dann hochladen. */
store.changed = k => { if (applying || !KEYS.includes(k) || !session()) return; dirty = true; clearTimeout(timer); timer = setTimeout(sync, 2500); };
if (enabled) {
  document.addEventListener('visibilitychange', () => { if (document.hidden ? timer : Date.now() - store.get('synced', 0) > 20000) sync(); });
  addEventListener('online', () => sync());
}

/* ---------- Abmelden und löschen ---------- */
/** Meldet nur dieses Gerät ab. Mit wipe wird es danach geleert, aber nur wenn vorher alles hochgeladen ist. */
export async function signOut(wipe) {
  await running; const saved = await sync(); if (wipe && !saved) return false; const s = session();
  if (s) await call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {}); drop(); state.sync = ''; if (wipe) clear(); return true;
}
export async function remove() { await running; await db('/rest/v1/rpc/delete_account', {}); drop(); state.sync = ''; }
function clear() { for (const k of Object.keys(localStorage)) if (k.startsWith('pu.') && !/^pu\.(lang|theme|board|sound|vib|offline|upcheck|upseen|qhelp|coachTalk)$/.test(k)) store.drop(k.slice(3)); }
