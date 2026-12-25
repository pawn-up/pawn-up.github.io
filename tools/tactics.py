import chess,subprocess,random,sys,json,time
seed=int(sys.argv[1]);T=float(sys.argv[2]);random.seed(seed)
p=subprocess.Popen(['node','engine/stockfish-19-lite-single.js'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
def s(x):p.stdin.write(x+'\n');p.stdin.flush()
s('uci');s('setoption name MultiPV value 5');s('isready')
while p.stdout.readline().strip()!='readyok':pass
def ev(b,d):
    s('position fen '+b.fen());s('go depth %d'%d);r={}
    while 1:
        l=p.stdout.readline().split()
        if l[0]=='bestmove':break
        if 'multipv' in l and 'score' in l:
            i=l.index('score');v=int(l[i+2]);m=v if l[i+1]=='mate' else None
            c=v if m is None else (30000-abs(v))*(1 if v>0 else -1)
            r[int(l[l.index('multipv')+1])]=(c,m,l[l.index('pv')+1:])
    return [r[k] for k in sorted(r)]
def mate(b,n):   # can side to move force mate within n
    for m in sorted(b.legal_moves,key=lambda m:not b.gives_check(m)):
        if n==1 and not b.gives_check(m):break
        if after(b,m,n):return True
    return False
def after(b,m,n):
    b.push(m);ok=True
    try:
        if b.is_checkmate():return True
        if n==1 or b.is_stalemate() or b.is_insufficient_material():return False
        rs=sorted(b.legal_moves,key=lambda r:not b.is_capture(r))
        for r in rs:
            b.push(r);x=mate(b,n-1);b.pop()
            if not x:return False
        return True
    finally:b.pop()
def build(b,n):  # unique line; None if ambiguous
    keys=[m for m in b.legal_moves if after(b,m,n)]
    if n==1: return [[m.uci() for m in keys]] if len(keys)==1 else None
    if len(keys)!=1 or mate(b,n-1):return None
    b.push(keys[0]);best=None
    for r in b.legal_moves:
        b.push(r)
        if not mate(b,n-2) if n>2 else True:
            if n==2: sub=[[m.uci() for m in b.legal_moves if after(b,m,1)]]
            else: sub=build(b,n-1)
            if sub:
                c=(len(sub[-1]),-int(b.is_check()),random.random())
                if best is None or c<best[0]:best=(c,[keys[0].uci(),r.uci()]+sub)
        b.pop()
    b.pop();return best and best[1]
end=time.time()+T
while time.time()<end:
    b=chess.Board();s('ucinewgame');got=set();ply=0
    w=[random.choice([60,110,170]),random.choice([60,110,170])]
    while not b.is_game_over() and ply<140:
        r=ev(b,7)
        if not r:break
        c,m,pv=r[0]
        if m and 1<=m<=3 and m not in got and len(b.piece_map())>=6 and ply>14:
            try:l=build(b,m)
            except RecursionError:l=None
            if l:
                got.add(m);k=chess.Move.from_uci(l[0] if m>1 else l[0][0])
                q=(0 if b.gives_check(k) else 2)+(0 if b.is_capture(k) else 1)
                print(json.dumps(dict(n=m,fen=b.fen(),line=l,q=q,pc=len(b.piece_map()),lm=b.legal_moves.count(),prev=b.peek().uci())),flush=True)
        if m and m==1: mv=pv[0]
        else:
            # human-like: random among moves within a window
            win=w[ply%2]; o=[x for x in r if c-x[0]<=win]
            mv=random.choice(o)[2][0]
        b.push_uci(mv);ply+=1
