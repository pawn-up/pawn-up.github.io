// blunder: Chance auf einen beliebigen Zug. window: wie viel schlechter (in Hundertstelbauern) ein Zug sein darf.
export const BOTS = [
  { id: 'kruemel', name: 'Krümel', type: 'p', bg: '#F7A6A0', body: '#FFFDF7', mood: 0, blunder: .75, window: 600, depth: 1, multipv: 10, de: ['Hallo! Ich lerne noch, wie die Figuren ziehen.', 'Zieht oft einfach irgendwas'], en: ["Hi! I'm still learning how the pieces move.", 'Often just plays anything'] },
  { id: 'hoppel', name: 'Hoppel', type: 'n', bg: '#9BD8F0', body: '#FFFDF7', mood: 0, blunder: .5, window: 400, depth: 1, multipv: 10, de: ['Springer sind die besten Figuren, oder?', 'Lässt gern Figuren stehen'], en: ['Knights are the best pieces, right?', 'Likes to leave pieces hanging'] },
  { id: 'zack', name: 'Zack', type: 'b', bg: '#FFD36E', body: '#FFFDF7', mood: 0, blunder: .3, window: 250, depth: 2, multipv: 8, de: ['Ich komme immer schräg von der Seite.', 'Macht noch einige Fehler'], en: ['I always come in at an angle.', 'Still makes a few mistakes'] },
  { id: 'klotz', name: 'Klotz', type: 'r', bg: '#B7E3A1', body: '#FFFDF7', mood: 1, blunder: .15, window: 150, depth: 3, multipv: 6, de: ['An mir kommst du nicht so leicht vorbei.', 'Solide, patzt ab und zu'], en: ["You won't get past me that easily.", 'Solid, slips now and then'] },
  { id: 'magnolia', name: 'Magnolia', type: 'q', bg: '#F3B0DA', body: '#FFFDF7', mood: 1, blunder: .05, window: 90, depth: 5, multipv: 5, de: ['Nimm dir Zeit. Du wirst sie brauchen.', 'Bestraft einfache Fehler'], en: ["Take your time. You'll need it.", 'Punishes simple mistakes'] },
  { id: 'basalt', name: 'Basalt', type: 'k', bg: '#C9CCD6', body: '#3D2852', mood: 1, blunder: 0, window: 40, depth: 6, multipv: 4, de: ['Zeig mir, was du gelernt hast.', 'Für starke Vereinsspieler'], en: ['Show me what you have learned.', 'For strong club players'] },
  { id: 'onyx', name: 'Onyx', type: 'n', bg: '#D3B4F2', body: '#241433', mood: 2, blunder: 0, window: 0, depth: 10, multipv: 1, de: ['Ich sehe jede Gabel, bevor du sie siehst.', 'Schlägt fast alle Menschen'], en: ['I see every fork before you do.', 'Beats almost every human'] },
  { id: 'stockfish', name: 'Stockfish', type: 'q', bg: '#2F7F78', body: '#FFC93C', mood: 2, blunder: 0, window: 0, movetime: 1200, multipv: 1, de: ['Volle Kraft. Viel Glück.', 'Die Engine ohne Bremse'], en: ['Full power. Good luck.', 'The engine without brakes'] },
];
/** Wählt aus Stockfishs Vorschlägen je nach Stärke des Bots. */
export function choose(bot, res, legal, rnd = Math.random) {
  if (rnd() < bot.blunder) return legal[Math.floor(rnd() * legal.length)];
  if (!bot.window || res.lines.length < 2) return res.best;
  const top = res.lines[0].cp, ok = res.lines.filter(l => top - l.cp <= bot.window);
  return ok[Math.floor(rnd() * ok.length)].pv[0];
}
