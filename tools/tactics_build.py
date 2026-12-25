"""Fasst die Ausgaben von tactics.py zu data/tactics.txt zusammen (jede Lösung wird erneut geprüft)."""
import sys, json, glob, chess
rows = []; seen = set()
for f in sys.argv[2:]:
    for l in open(f):
        try: d = json.loads(l)
        except ValueError: continue
        k = d['fen'].split(' ')[0]
        if k in seen: continue
        seen.add(k); b = chess.Board(d['fen']); line = [x if isinstance(x, str) else x[0] for x in d['line']]
        for u in line: b.push(b.parse_uci(u))
        assert b.is_checkmate() and len(line) == 2 * d['n'] - 1
        r = {1: 350, 2: 800, 3: 1250}[d['n']] + d['q'] * 70 + min(d['lm'], 50) * 3 + min(d['pc'], 30) * 3
        rows.append((r, d['n'], d['fen'], d['prev'], ' '.join(line)))
out = []
for n, cap in ((1, 260), (2, 300), (3, 200)):
    s = sorted(r for r in rows if r[1] == n); step = max(1, len(s) / cap)
    out += [s[int(i * step)] for i in range(min(cap, len(s)))]
open(sys.argv[1], 'w').write('\n'.join('|'.join(map(str, r)) for r in sorted(out)) + '\n'); print(len(rows), len(out))
