// Eigene Figuren im Feld 100 x 100: [Umriss, Innenlinien]
const ball = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
export const SHAPE = {
  p: ['M28 86H72C72 72 58 68 57 50H43C42 68 28 72 28 86z' + ball(50, 36, 16), ''],
  r: ['M24 86H76V76L68 70 66 42 75 35V16H63V25H56V16H44V25H37V16H25V35L34 42 32 70 24 76z', 'M34 42H66M32 70H68'],
  n: ['M28 86H78C80 50 74 22 48 18L43 9 38 20C30 27 26 38 17 52 14 60 22 67 29 63L36 57C42 58 47 54 50 49 52 62 30 68 28 86z', 'M56 25C67 34 70 52 70 74M38 34h2'],
  b: ['M24 86H76L74 76 60 72V63C78 50 66 30 50 18 34 30 22 50 40 63V72L26 76z' + ball(50, 13, 5.5), 'M50 33V51M41 42H59M40 63H60'],
  q: ['M26 86H74L72 70 86 34 68 51 64 24 50 48 36 24 32 51 14 34 28 70z' + ball(14, 29, 5.5) + ball(36, 18, 5.5) + ball(64, 18, 5.5) + ball(86, 29, 5.5), 'M28 70C42 65 58 65 72 70'],
  k: ['M26 86H74L73 71C98 50 82 28 58 40L54 32H53.5V21H61V14H53.5V7H46.5V14H39V21H46.5V32H46L42 40C18 28 2 50 27 71z', 'M27 71C42 66 58 66 73 71M50 44V66'],
};
export const piece = (type, white, cls = '') => {
  const [d, i] = SHAPE[type], a = white ? '#1C1028' : '#F1E6FA', f = white ? '#FFFDF7' : '#241433';
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="${a}" stroke-linejoin="round" stroke-linecap="round"><path d="${d}" stroke-width="${white ? 7 : 5}"/><path d="${d}" fill="${f}" stroke="none"/><path d="${i}" stroke-width="3.4"/></g></svg>`;
};
export const glyph = type => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${SHAPE[type][0]}" fill="currentColor"/></svg>`;

// Gesichter für Bots und Trainerin: Figur mit Augen auf farbigem Grund
const FACE = { p: [50, 36, 6], r: [50, 52, 7], n: [36, 38, 5], b: [50, 46, 6.5], q: [50, 62, 8], k: [50, 54, 9] };
export const avatar = (type, bg, body, mood = 0) => {
  const [x, y, g] = FACE[type], d = SHAPE[type][0];
  const eye = s => `<circle cx="${x + s * g}" cy="${y}" r="4.4" fill="#fff"/><circle cx="${x + s * g + 1}" cy="${y + .6}" r="2.3" fill="#1C1028"/>`;
  const brow = mood > 1 ? `<path d="M${x - g - 4} ${y - 8}l8 3M${x + g + 4} ${y - 8}l-8 3" stroke-width="2.6"/>` : '';
  const mouth = mood > 1 ? `M${x - 4} ${y + 9}h8` : `M${x - 5} ${y + 7}q5 ${mood ? 4 : 7} 10 0`;
  return `<svg class="avatar" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/><path d="M0 72Q50 56 100 72V100H0z" fill="#1C1028" opacity=".16"/><path d="${d}" fill="none" stroke="#1C1028" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="${body}"/>${eye(-1)}${eye(1)}<g fill="none" stroke="#1C1028" stroke-width="2.4" stroke-linecap="round">${brow}<path d="${mouth}"/></g></svg>`;
};
export const coach = () => avatar('p', '#FFC93C', '#FFFDF7');

const P = {
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  home: 'M4 11L12 4l8 7v9h-5v-6H9v6H4z', tactic: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 100 8 4 4 0 000-8z', learn: 'M2 9l10-5 10 5-10 5zM6 12v5c4 3 8 3 12 0v-5', bot: 'M5 8h14v11H5zM12 8V4M9 13h.01M15 13h.01M2 12v4M22 12v4',
  logic: 'M4 4h16v16H4zM4 12h16M12 4v16', back: 'M15 5l-7 7 7 7', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', hint: 'M9 18h6M10 21h4M8.500 14.500a6 6 0 117 0L15 16H9z', undo: 'M9 6L4 11l5 5M4 11h10a5 5 0 010 10h-2', flip: 'M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4', flag: 'M6 21V4h12l-3 4 3 4H6', heart: 'M12 20C2 13 4 5 8.500 5 10.500 5 12 7 12 7s1.500-2 3.500-2C20 5 22 13 12 20z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', clock: 'M12 4a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 8v5l3 2M9 1h6', check: 'M5 13l4 4L19 7', flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z', erase: 'M5 6l14 12M19 6L5 18', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
};
export const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
