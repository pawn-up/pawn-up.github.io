// Stockfish (GPLv3) als Worker mit einem Thread: braucht keine besonderen Server-Header.
let boot = null, worker = null, lines = [], waiting = null, chain = Promise.resolve();
const send = s => worker.postMessage(s);
function start() {
  return boot ||= (async () => {
    const base = new URL('../engine/stockfish-19-lite-single', import.meta.url).href;
    const [js, wasm] = await Promise.all([fetch(base + '.js').then(r => r.blob()), fetch(base + '.wasm').then(r => r.arrayBuffer())]);
    const w = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })), j = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
    worker = new Worker(j + '#' + encodeURIComponent(w));
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error('Stockfish: timeout')), 60000);
      worker.onerror = e => { clearTimeout(timer); no(new Error(e.message || 'Stockfish')); };
      worker.onmessage = e => { if (String(e.data).startsWith('uciok')) { clearTimeout(timer); ok(); } };
      send('uci');
    });
    worker.onmessage = e => String(e.data).split('\n').forEach(read);
    worker.onerror = () => { const w = waiting; waiting = boot = null; worker?.terminate(); worker = null; w?.no(new Error('Stockfish: abgestürzt')); };
  })().catch(e => { boot = null; worker?.terminate(); worker = null; throw e; });
}
function read(l) {
  if (l.startsWith('bestmove')) { const w = waiting; waiting = null; w?.ok({ best: l.split(' ')[1], lines: lines.filter(Boolean) }); return; }
  const p = parseInfo(l); if (p) lines[p.i] = p;
}
export function parseInfo(l) {
  const m = / multipv (\d+) .*?score (cp|mate) (-?\d+).*? pv (.+)/.exec(l); if (!m || / (lower|upper)bound /.test(l)) return null;
  const v = +m[3]; return { i: m[1] - 1, cp: m[2] === 'cp' ? v : v > 0 ? 30000 - v : -30000 - v, mate: m[2] === 'mate' ? v : null, pv: m[4].trim().split(' ') };
}
/** Suchaufträge laufen nacheinander. */
export function search(fen, moves, { depth, movetime, multipv = 1, limit = 0 }) {
  const run = async () => {
    await start(); lines = [];
    send('setoption name MultiPV value ' + multipv); send('setoption name UCI_LimitStrength value ' + !!limit); if (limit) send('setoption name UCI_Elo value ' + limit);
    send(`position fen ${fen}${moves.length ? ' moves ' + moves.join(' ') : ''}`);
    return new Promise((ok, no) => { waiting = { ok, no }; send(movetime ? 'go movetime ' + movetime : 'go depth ' + depth); });
  };
  const job = () => run().catch(run); // nach einem Absturz einmal neu starten
  const r = chain.then(job, job); chain = r.catch(() => {}); return r;
}
export const stop = () => { if (waiting) send('stop'); };
