import chess
S='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
L=[
('p','Was die Figuren wert sind','What the pieces are worth',[
('Jede Figur hat ungefähr einen Wert: Bauer 1, Springer 3, Läufer 3, Turm 5, Dame 9. Der König ist unbezahlbar.','Every piece has a rough value: pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is priceless.',S,'','',''),
('Dein Turm kann zwei Figuren schlagen, keine ist gedeckt. Nimm die wertvollere.','Your rook can take two pieces and neither is protected. Take the more valuable one.','7k/8/8/q2R2n1/8/8/8/6K1 w - - 0 1','d5a5','Genau, eine Dame ist dreimal so viel wert wie ein Springer.','Right, a queen is worth three times as much as a knight.'),
('Vorsicht, manche Figuren sind gedeckt. Welche kann deine Dame umsonst nehmen?','Careful, some pieces are protected. Which one can your queen take for free?','6k1/5p2/2p3pb/3n4/8/8/3Q4/6K1 w - - 0 1','d2h6','Richtig. Den Springer deckt der Bauer auf c6, der Läufer stand frei.','Right. The pawn on c6 protects the knight, but the bishop was free.')]),
('r','Turm und Läufer','Rook and bishop',[
('Der Turm zieht gerade, so weit der Weg frei ist. Schlage mit ihm den Läufer.','The rook moves in straight lines as far as the path is clear. Use it to take the bishop.','6k1/8/8/8/1b2R3/8/8/6K1 w - - 0 1','e4b4','Gut. Auf einer freien Reihe reicht der Turm bis zum Rand.','Good. On an open rank the rook reaches all the way to the edge.'),
('Der Läufer zieht schräg und bleibt immer auf seiner Feldfarbe. Schlage den Turm.','The bishop moves diagonally and always stays on its own colour. Take the rook.','r5k1/8/8/8/8/8/6B1/6K1 w - - 0 1','g2a8','Sehr gut, quer über das ganze Brett.','Very good, right across the whole board.')]),
('q','Dame und König','Queen and king',[
('Die Dame zieht wie Turm und Läufer zusammen. Schlage den ungedeckten Turm.','The queen moves like a rook and a bishop combined. Take the unprotected rook.','3Q4/6k1/8/8/7r/8/8/4K3 w - - 0 1','d8h4','Richtig, schräg wie ein Läufer.','Right, diagonally like a bishop.'),
('Der König zieht nur ein Feld weit, dafür in jede Richtung. Schlage den Bauern, der dich angreift.','The king moves only one square, but in any direction. Take the pawn that attacks you.','6k1/8/8/8/8/8/5p2/6K1 w - - 0 1','g1f2','Richtig, der Bauer war nicht gedeckt.','Right, the pawn was not protected.')]),
('n','Der Springer','The knight',[
('Der Springer springt zwei Felder gerade und eins zur Seite, auch über andere Figuren. Schlage die Dame.','The knight jumps two squares straight and one to the side, even over other pieces. Take the queen.','6k1/8/8/3q4/3P4/2N5/2PPP3/4K3 w - - 0 1','c3d5','Super. Den Springer kann niemand versperren.','Great. Nothing can block a knight.'),
('In der Mitte ist der Springer stark, am Rand schwach. Bringe ihn auf eines der vier Mittelfelder.','A knight is strong in the centre and weak at the edge. Bring it to one of the four centre squares.','6k1/8/8/8/8/5N2/8/6K1 w - - 0 1','f3d4,f3e5','Von dort erreicht er bis zu acht Felder.','From there it reaches up to eight squares.')]),
('p','Der Bauer','The pawn',[
('Der Bauer zieht geradeaus, schlägt aber schräg. Schlage den Springer.','The pawn moves straight ahead but captures diagonally. Take the knight.','6k1/8/8/3n1p2/4P3/8/8/6K1 w - - 0 1','e4d5','Gut. Der Springer ist mehr wert als der andere Bauer.','Good. The knight is worth more than the other pawn.'),
('Erreicht ein Bauer die letzte Reihe, wird er zu einer neuen Figur. Hol dir eine Dame.','When a pawn reaches the last rank it becomes a new piece. Get yourself a queen.','8/P5k1/8/8/8/8/8/6K1 w - - 0 1','a7a8q','Aus einem Bauern wurde die stärkste Figur. Pawn up!','A pawn became the strongest piece. Pawn up!'),
('En passant: Zieht ein Bauer zwei Felder und landet neben deinem, darfst du ihn sofort schräg schlagen. Schwarz zog gerade d7 nach d5.','En passant: if a pawn moves two squares and lands next to yours, you may take it diagonally right away. Black just played d7 to d5.','6k1/8/8/3pP3/8/8/8/6K1 w - d6 0 1','e5d6','Genau. Das ist nur direkt im nächsten Zug erlaubt.','Exactly. This is only allowed on the very next move.')]),
('k','Schach abwehren','Getting out of check',[
('Gegen Schach gibt es drei Mittel: schlagen, dazwischenstellen oder wegziehen. Hier kannst du die angreifende Figur schlagen.','There are three answers to check: capture, block or move away. Here you can capture the attacker.','4r1k1/8/8/8/B7/8/5PPP/4K3 w - - 0 1','a4e8','Schlagen ist oft die beste Antwort.','Capturing is often the best answer.'),
('Diesmal geht Schlagen nicht. Stelle den Läufer direkt vor deinen König.','You cannot capture this time. Put the bishop right in front of your king.','4r1k1/5ppp/8/8/8/3B4/3P1PPP/3RK3 w - - 0 1','d3e2','Der Läufer schützt den König und ist selbst gedeckt.','The bishop shields the king and is protected itself.'),
('Hier hilft nur weglaufen. Finde ein sicheres Feld für den König.','Here you can only run. Find a safe square for the king.','6k1/8/8/8/8/8/8/4K2r w - - 0 1','@any','Gut, der König ist aus der Schusslinie.','Good, the king is out of the line of fire.')]),
('r','Matt auf der Grundreihe','Back-rank mate',[
('Matt heißt: Der König steht im Schach und kommt nicht heraus. Schwarz ist hinter den eigenen Bauern eingesperrt. Setze matt.','Checkmate means the king is in check and cannot escape. Black is locked in behind its own pawns. Give mate.','6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1','@mate','Matt! Achte auch bei dir auf ein Fluchtfeld für den König.','Mate! Make sure your own king has an escape square too.'),
('Noch einmal, jetzt mit der Dame.','Once more, this time with the queen.','6k1/5ppp/8/8/8/1Q6/5PPP/6K1 w - - 0 1','@mate','Sehr gut. Dieses Matt kommt in echten Partien ständig vor.','Very good. This mate comes up in real games all the time.')]),
('q','Matt mit Dame und Helfer','Mate with queen and helper',[
('Mit einem Helfer, der die Dame deckt, geht Matt am leichtesten. Setze matt.','Mate is easiest when a helper protects the queen. Give mate.','6k1/5p1p/5PpQ/8/8/8/6PP/6K1 w - - 0 1','@mate','Der Bauer auf f6 deckt die Dame, der König kann sie nicht schlagen.','The pawn on f6 protects the queen, so the king cannot take it.'),
('Hier hilft der Läufer. Setze matt.','Here the bishop helps. Give mate.','r4rk1/ppp2ppp/8/8/8/3B3Q/PPP3PP/6K1 w - - 0 1','@mate','Dame und Läufer zielen gemeinsam auf h7. Merk dir dieses Muster.','Queen and bishop both aim at h7. Remember this pattern.'),
('Auch der eigene König hilft. Setze matt.','Your own king can help too. Give mate.','4k3/8/4K3/8/8/8/8/Q7 w - - 0 1','@mate','Dein König nimmt dem anderen die Fluchtfelder.','Your king takes away the escape squares.')]),
('r','Treppenmatt','Ladder mate',[
('Zwei Türme treiben den König an den Rand: Einer sperrt, der andere gibt Schach. Gib Schach auf der siebten Reihe.','Two rooks push the king to the edge: one blocks, the other checks. Give check on the seventh rank.','8/6k1/R7/1R6/8/8/8/6K1 w - - 0 1','b5b7','Der König muss auf die letzte Reihe.','The king has to go to the last rank.'),
('Jetzt der letzte Schritt. Setze matt.','Now the last step. Give mate.','6k1/1R6/R7/8/8/8/8/6K1 w - - 0 1','@mate','Matt. Die Treppe klappt auch mit Dame und Turm.','Mate. The ladder also works with queen and rook.')]),
('q','Patt vermeiden','Avoiding stalemate',[
('Patt heißt: Der Gegner steht nicht im Schach, hat aber keinen Zug mehr. Das ist nur Remis. Dame nach f7 wäre hier patt. Setze stattdessen matt.','Stalemate means the opponent is not in check but has no legal move. That is only a draw. Queen to f7 would be stalemate here. Give mate instead.','7k/8/6K1/8/8/8/8/5Q2 w - - 0 1','@mate','Ein ganzer Punkt statt eines halben. Prüfe vor jedem Zug, ob der Gegner noch ziehen kann.','A full point instead of half. Before each move, check that your opponent can still move.')]),
('k','Rochade','Castling',[
('Bei der Rochade zieht der König zwei Felder zur Seite und der Turm springt über ihn. Ziehe den König von e1 nach g1.','When castling, the king moves two squares sideways and the rook jumps over it. Move the king from e1 to g1.','r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1','e1g1','Der König ist sicher und der Turm kommt ins Spiel.','The king is safe and the rook joins the game.'),
('König und Turm dürfen noch nicht gezogen haben, und der König darf nicht über ein bedrohtes Feld. Rochiere hier zur langen Seite, nach c1.','King and rook must not have moved yet, and the king may not cross an attacked square. Castle to the long side here, to c1.','r3kbnr/pppq1ppp/2npb3/4p3/4P3/2NPB3/PPPQ1PPP/R3KBNR w KQkq - 0 1','e1c1','Gut. Bei der langen Rochade steht der Turm danach auf d1.','Good. After castling long the rook stands on d1.')]),
('b','Rückzug, aber richtig','Retreating well',[
('Der Bauer auf b5 greift deinen Läufer an. Ziehe ihn auf ein Feld, auf dem ihn nichts schlagen kann.','The pawn on b5 attacks your bishop. Move it to a square where nothing can take it.','6k1/5ppp/p7/1p6/2B5/8/5PPP/6K1 w - - 0 1','c4b3,c4d3,c4e2,c4f1,c4d5','Sicher. Prüfe beim Rückzug immer das neue Feld.','Safe. Always check the new square when you retreat.'),
('Am besten ist ein Rückzug, der selbst droht. Der Springer greift deine Dame an. Weiche aus und setze dabei matt.','The best retreat makes a threat of its own. The knight attacks your queen. Step away and give mate.','6k1/5ppp/8/Q7/8/1n6/5PPP/6K1 w - - 0 1','@mate','Perfekt. Suche vor jedem Rückzug erst nach einem starken Gegenzug.','Perfect. Before retreating, look for a strong reply first.')]),
('n','Gabel','Fork',[
('Eine Gabel greift zwei Ziele gleichzeitig an. Finde den Springerzug, der König und Turm angreift.','A fork attacks two targets at once. Find the knight move that attacks king and rook.','r3k3/pp3ppp/8/1N6/8/8/5PPP/6K1 w - - 0 1','b5c7','Der König muss ziehen, danach nimmst du den Turm.','The king must move, then you take the rook.'),
('Auch Bauern können gabeln. Greife beide Springer auf einmal an.','Pawns can fork too. Attack both knights at once.','6k1/5ppp/8/2n1n3/8/8/3P1PPP/6K1 w - - 0 1','d2d4','Einer der beiden Springer geht verloren.','One of the two knights will be lost.')]),
('b','Fesselung','Pin',[
('Eine gefesselte Figur darf nicht ziehen, weil dahinter der König steht. Fessle den Springer mit dem Läufer.','A pinned piece may not move because its king is behind it. Pin the knight with your bishop.','4k3/ppp2ppp/2n5/8/8/8/PPP2PPP/4KB2 w - - 0 1','f1b5','Der Springer steht fest.','The knight is stuck.'),
('Dein Turm fesselt den Springer auf e5. Greife ihn mit einem Bauern an.','Your rook pins the knight on e5. Attack it with a pawn.','4k3/ppp2ppp/8/4n3/8/8/PPP2PPP/4R1K1 w - - 0 1','f2f4','Er kann nicht weg. Im nächsten Zug gewinnst du ihn.','It cannot leave. You win it on the next move.')]),
('r','Spieß','Skewer',[
('Beim Spieß steht der König vorne: Er muss weg, und dahinter fällt eine Figur. Gib Schach mit dem Turm.','In a skewer the king stands in front: it must move, and the piece behind it falls. Give check with the rook.','8/8/8/q2k4/8/8/6K1/7R w - - 0 1','h1h5','Der König muss weg, dann schlägst du die Dame auf a5.','The king must move, then you take the queen on a5.'),
('Mit dem Läufer geht es schräg. Greife König und Dame an.','With the bishop it works diagonally. Attack king and queen.','7q/8/8/4k3/8/8/8/1KB5 w - - 0 1','c1b2','Hinter dem König wartet die Dame auf h8.','Behind the king, the queen on h8 is waiting.')]),
('b','Abzugsangriff','Discovered attack',[
('Zieht eine Figur weg und öffnet die Linie für die Figur dahinter, ist das ein Abzug. Ziehe den Läufer mit Schach weg, damit der Turm die Dame angreift.','When a piece moves away and opens a line for the piece behind it, that is a discovered attack. Move the bishop with check so the rook attacks the queen.','3q2k1/5ppp/8/8/8/3B4/5PPP/3R2K1 w - - 0 1','d3h7','Schwarz muss auf das Schach reagieren, dann nimmt dein Turm die Dame.','Black must answer the check, then your rook takes the queen.')]),
('p','Gut in die Partie starten','A good start to the game',[
('Drei Regeln für den Anfang: Mitte besetzen, Figuren entwickeln, König sichern. Ziehe einen Mittelbauern zwei Felder vor.','Three rules for the opening: take the centre, develop your pieces, secure your king. Push a centre pawn two squares.',S,'e2e4,d2d4','Das öffnet auch Wege für Läufer und Dame.','This also opens paths for bishop and queen.'),
('Entwickle einen Springer Richtung Mitte und greife dabei den Bauern auf e5 an.','Develop a knight towards the centre and attack the pawn on e5.','rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1','g1f3','Ein Zug, zwei Aufgaben erledigt.','One move, two jobs done.'),
('Achtung, Schäfermatt! Weiß droht mit der Dame auf f7 matt zu setzen. Du spielst Schwarz: Wehre die Drohung ab.',"Watch out for the scholar's mate! White threatens mate with the queen on f7. You play Black: stop the threat.",'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 1','g7g6,d8e7,d8f6,g8h6','Gut verteidigt. Danach entwickelst du deine Figuren in Ruhe weiter.','Well defended. Now you can calmly keep developing your pieces.')]),
]
o=[];n=0
for sym,de,en,st in L:
    o.append(f'#{sym}|{de}|{en}')
    for d,e,fen,mv,pd,pe in st:
        n+=1;b=chess.Board(fen);assert b.is_valid(),(de,fen,b.status())
        ms=[m for m in b.legal_moves]
        if mv=='@mate':
            k=[m for m in ms if (b.push(m),b.is_checkmate(),b.pop())[1]];assert k,(de,fen);mv=','.join(m.uci() for m in k)
        elif mv=='@any': mv=','.join(m.uci() for m in ms)
        elif mv:
            for m in mv.split(','):assert chess.Move.from_uci(m) in ms,(de,m)
        print(de,mv)
        o.append('|'.join([d,e,fen,mv,pd,pe]))
open('data/lessons.txt','w').write('\n'.join(o));print(len(L),n)
