import { store, t } from './util.js';
// Jeder Bot ist ein Material, je härter, desto stärker. Alle spielen mit Stockfish.
// blunder: Chance auf einen beliebigen Zug. window: wie viel schlechter (in Hundertstelbauern) ein Zug sein darf. limit: Stockfishs eigene Elo-Bremse.
// elo: geschätzt aus rund 660 Partien der Bots untereinander und gegen Stockfish mit begrenzter Stärke (tools/bots_check.mjs).
// Unter 1200 ist die Skala gestaucht, weil sich dort Engine- und Menschenwertungen stark unterscheiden.
export const BOTS = [
  { id: 'cork', name: 'Cork', elo: 100, blunder: .92, window: 700, depth: 1, multipv: 10, de: 'Zieht fast immer zufällig.', en: 'Moves almost at random.', hi: ['Leicht wie Kork. Leg los!', 'Light as cork. Go ahead!'] },
  { id: 'chalk', name: 'Chalk', elo: 250, blunder: .6, window: 500, depth: 1, multipv: 10, de: 'Lässt oft Figuren stehen.', en: 'Often leaves pieces hanging.', hi: ['Ich zerbrösle schnell.', 'I crumble easily.'] },
  { id: 'clay', name: 'Clay', elo: 400, blunder: .47, window: 400, depth: 1, multipv: 10, de: 'Schlägt gern, übersieht viel.', en: 'Loves captures, misses a lot.', hi: ['Noch bin ich formbar.', 'Still easy to shape.'] },
  { id: 'pine', name: 'Pine', elo: 750, blunder: .36, window: 320, depth: 2, multipv: 8, de: 'Kennt einfache Drohungen.', en: 'Knows simple threats.', hi: ['Weiches Holz, klare Linie.', 'Soft wood, straight grain.'] },
  { id: 'walnut', name: 'Walnut', elo: 1050, blunder: .2, window: 220, depth: 3, multipv: 8, de: 'Solide, patzt ab und zu.', en: 'Solid, slips now and then.', hi: ['Mich knackst du nicht so leicht.', "I'm a tough nut to crack."] },
  { id: 'copper', name: 'Copper', elo: 1400, blunder: .09, window: 140, depth: 4, multipv: 6, de: 'Bestraft hängende Figuren.', en: 'Punishes hanging pieces.', hi: ['Ich leite Druck gut weiter.', 'I conduct pressure well.'] },
  { id: 'brass', name: 'Brass', elo: 1750, blunder: .05, window: 100, depth: 5, multipv: 5, de: 'Rechnet ein paar Züge voraus.', en: 'Thinks a few moves ahead.', hi: ['Glänzend, dass du da bist.', 'Polished and ready.'] },
  { id: 'jade', name: 'Jade', elo: 1900, limit: 1900, movetime: 80, multipv: 1, de: 'Spielt auf Vereinsniveau.', en: 'Plays at club level.', hi: ['Geduld ist meine Stärke.', 'Patience is my strength.'] },
  { id: 'marble', name: 'Marble', elo: 2050, blunder: .02, window: 70, depth: 6, multipv: 5, de: 'Stark in Taktik.', en: 'Strong at tactics.', hi: ['Kühl und glatt. Du bist dran.', 'Cool and smooth. Your turn.'] },
  { id: 'steel', name: 'Steel', elo: 2200, limit: 2500, movetime: 80, multipv: 1, de: 'Macht kaum Fehler.', en: 'Hardly makes mistakes.', hi: ['An mir verbiegt sich nichts.', 'I do not bend.'] },
  { id: 'onyx', name: 'Onyx', elo: 2700, depth: 10, multipv: 1, de: 'Stärker als fast jeder Mensch.', en: 'Stronger than almost any human.', hi: ['Ich sehe alles.', 'I see everything.'] },
  { id: 'titan', name: 'Titan', elo: 3000, movetime: 1200, multipv: 1, de: 'Stockfish mit voller Kraft.', en: 'Stockfish at full power.', hi: ['Viel Glück.', 'Good luck.'] },
];
const OLD = ['cork', 'chalk', 'pine', 'walnut', 'copper', 'jade', 'onyx', 'titan']; // Nummern aus Version 1.0
/** Der Coach spielt so stark wie der Bot auf seiner Stufe. Die Stufe steigt nach einem Sieg und fällt nach einer Niederlage. */
export const coachLevel = () => { const b = store.get('beaten', {}), i = BOTS.map(x => !!b[x.id]).lastIndexOf(true); return Math.min(BOTS.length - 1, store.get('coach', Math.max(0, i))); };
export const botOf = id => id === 'friend' ? { id, name: t('Freund', 'Friend'), elo: 0 } : id === 'coach' ? { ...BOTS[coachLevel()], id: 'coach', name: 'Coach' } : BOTS.find(b => b.id === (typeof id === 'number' ? OLD[id] : id));
/** Wählt aus Stockfishs Vorschlägen je nach Stärke des Bots. */
export function choose(bot, res, legal, rnd = Math.random) {
  if (rnd() < (bot.blunder || 0)) return legal[Math.floor(rnd() * legal.length)];
  if (!bot.window || res.lines.length < 2) return res.best;
  const top = res.lines[0].cp, ok = res.lines.filter(l => top - l.cp <= bot.window);
  return ok[Math.floor(rnd() * ok.length)].pv[0];
}
