// 1v1 gegen Freunde: Partien über den eigenen Server, ohne Konto. Der Server kennt nur Namen, Züge und Uhren.
import { URL_, KEY } from './config.js';
import { call } from './account.js';

/** Welche Spielarten diese App kann: 1 = Chess960, King of the Hill, 3-Schach, Crazyhouse, 2 = dazu Atomic, Räuberschach, Horde, Duck Chess, Fog of War. Ältere Apps kommen in solche Partien nicht hinein. */
const RULES = 2;
const rpc = (fn, body) => call('/rest/v1/rpc/duel_' + fn, { body });
/** 'gone' | 'full' | 'busy' | 'offline' | 'setup' | 'error' */
export const trouble = e => ['gone', 'full', 'busy', 'update'].find(k => e.message === k) || (e.code === 'PGRST202' ? 'setup' : e.status ? 'error' : 'offline');
export const create = (name, secs, inc, side, variant = 'std') => rpc('new', { p_name: name, p_secs: secs, p_inc: inc, p_side: side, p_variant: variant });
/** Bedenkzeiten in Sekunden und Zuschlag pro Zug, wie auf den großen Schachseiten üblich. */
export const TIMES = { bullet: [[20, 1], [30, 0], [60, 0], [60, 1], [120, 1]], blitz: [[180, 0], [180, 2], [300, 0], [300, 2], [300, 5]], rapid: [[600, 0], [600, 5], [900, 10], [1200, 0], [1800, 0], [3600, 0]] };
/** Gerechnet wird mit 40 Zügen: unter 3 Minuten Bullet, unter 10 Minuten Blitz, sonst Schnellschach. */
export const kind = (secs, inc) => { const s = secs + 40 * inc; return s < 180 ? 'bullet' : s < 600 ? 'blitz' : 'rapid'; };
export const fits = (secs, inc) => Number.isInteger(secs) && Number.isInteger(inc) && secs >= 10 && secs <= 10800 && inc >= 0 && inc <= 180;
export const peek = code => rpc('peek', { p_code: code, p_v: RULES });
export const join = (code, name) => rpc('join', { p_code: code, p_name: name, p_v: RULES });
/** Zieht eine Einladung zurück, die niemand mehr braucht. */
export const drop = d => rpc('act', { p_id: d.id, p_key: d.key, p_act: 'abort' }).catch(() => {});
export const LINK = 'https://pawn-up.github.io/#join-';
/** Macht aus Eingetipptem oder einem eingefügten Link einen Code, sonst ''. */
export const codeOf = s => (/(?:join-|c=)([a-z2-9]{6})\b/i.exec(s)?.[1] || (/^[a-z2-9]{6}$/i.test(s.replace(/[\s-]/g, '')) ? s.replace(/[\s-]/g, '') : '')).toUpperCase();

/**
 * Hält eine Partie auf dem Laufenden. Ein kurzer Anstoß über Realtime sagt nur „es gibt etwas Neues“, der Stand selbst kommt immer aus der Datenbank.
 * Klappt Realtime nicht, wird stattdessen öfter nachgefragt.
 */
export function live({ id, key }, on) {
  const me = { p_id: id, p_key: key }, topic = 'realtime:duel-' + id; let ws = null, joined = false, ref = 0, beat = 0, timer = 0, retry = 1000, closed = false, pulling = false, again = false;
  const send = (event, payload, to = topic) => ws?.readyState === 1 && ws.send(JSON.stringify({ topic: to, event, payload, ref: String(++ref), join_ref: '1' }));
  const poke = () => { if (joined) send('broadcast', { type: 'broadcast', event: 'go', payload: {} }); };
  async function pull() {
    if (closed) return; if (pulling) { again = true; return; } clearTimeout(timer); pulling = true;
    let s = null, bad; try { s = await rpc('get', me); } catch (e) { bad = trouble(e); }
    pulling = false; if (closed) return; try { on(s, bad); } finally { if (again) { again = false; pull(); } else timer = setTimeout(pull, joined ? 5000 : 1500); }
  }
  function connect() {
    if (closed) return; try { ws = new WebSocket(`${URL_.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`); } catch { return; }
    ws.onopen = () => { send('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }); beat = setInterval(() => send('heartbeat', {}, 'phoenix'), 20000); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.topic !== topic) return; if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !joined) { joined = true; retry = 1000; pull(); } else if (m.event === 'broadcast') pull(); else if (m.event === 'phx_error' || m.event === 'phx_close') ws.close(); };
    ws.onclose = () => { clearInterval(beat); joined = false; if (!closed) { setTimeout(connect, retry); retry = Math.min(30000, retry * 2); } };
  }
  const wake = () => { if (!document.hidden) pull(); };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); connect(); pull();
  const told = p => p.then(s => { poke(); return s; });
  return {
    move: (n, u, end) => told(rpc('move', { ...me, p_n: n, p_move: u, p_end: end })), act: a => told(rpc('act', { ...me, p_act: a })), pull,
    close() { closed = true; clearTimeout(timer); clearInterval(beat); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); try { ws?.close(); } catch { /* schon zu */ } },
  };
}
