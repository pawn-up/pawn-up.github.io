-- Pawn Up: 1v1 gegen Freunde. Einmal im SQL-Editor von Supabase ausführen, mehrmals schadet nicht.
-- Ohne Konto: Wer mitspielt, hat einen geheimen Schlüssel für genau diese Partie. Die Tabelle selbst ist für niemanden lesbar.
create table if not exists public.duels (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  key_w uuid, key_b uuid,
  name_w text, name_b text,
  secs integer not null, inc integer not null,
  moves text[] not null default '{}',
  state text not null default 'open',
  result text, why text, draw text, again text,
  next uuid,
  ms_w integer not null, ms_b integer not null,
  turn_at timestamptz not null default now(),
  seen_w timestamptz, seen_b timestamptz,
  rev integer not null default 1,
  made timestamptz not null default now(),
  touched timestamptz not null default now()
);
-- Die erste Fassung zählte die Bedenkzeit in Minuten, jetzt sind es Sekunden.
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'duels' and column_name = 'base') then
    alter table public.duels rename column base to secs; update public.duels set secs = secs * 60; drop function if exists public.duel_new(text, integer, integer, text);
  end if;
end $$;
-- Spielart und Startstellung (Nummer der Grundreihe, nur bei Chess960 zufällig).
alter table public.duels add column if not exists variant text not null default 'std';
alter table public.duels add column if not exists pos integer not null default 518;
-- Wertung: geheime Spielerkennung beider Seiten, Wertung beim Start und was die Partie daran geändert hat.
alter table public.duels add column if not exists rated boolean not null default false, add column if not exists pl_w uuid, add column if not exists pl_b uuid,
  add column if not exists elo_w integer, add column if not exists elo_b integer, add column if not exists gain_w integer, add column if not exists gain_b integer;
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;
-- Eine Zeile je Spieler und Klasse (bullet, blitz, rapid, daily oder eine Variante), angelegt erst nach der ersten gewerteten Partie. rd sagt, wie unsicher die Wertung noch ist.
create table if not exists public.elos (
  player uuid not null, cat text not null,
  elo double precision not null default 300 check (elo between 100 and 4000), rd double precision not null default 350 check (rd between 50 and 350),
  games integer not null default 0, best integer not null default 300, touched timestamptz not null default now(),
  primary key (player, cat)
);
alter table public.elos enable row level security;
revoke all on public.elos from anon, authenticated;

create or replace function public.duel_side(d public.duels, p_key uuid) returns text language sql immutable set search_path = '' as $$
  select case p_key when d.key_w then 'w' when d.key_b then 'b' end $$;
create or replace function public.duel_turn(d public.duels) returns text language sql immutable set search_path = '' as $$
  select case when cardinality(d.moves) % 2 = 0 then 'w' else 'b' end $$;
-- Tagespartie: ab einem Tag Bedenkzeit gilt secs für jeden einzelnen Zug, nicht für die ganze Partie.
create or replace function public.duel_days(d public.duels) returns boolean language sql immutable set search_path = '' as $$ select d.secs >= 86400 $$;
-- Was gelöscht werden darf: normale Partien nach einem Tag, beendete Tagespartien nach einer Woche, verlassene eine Woche nach Ablauf der Bedenkzeit.
create or replace function public.duel_old(d public.duels) returns boolean language sql stable set search_path = '' as $$
  select d.touched < now() - case when d.secs < 86400 then interval '1 day' when d.state = 'over' then interval '7 days' else d.secs * interval '1 second' + interval '7 days' end $$;
-- Restzeit in Millisekunden. Die Uhr läuft erst, wenn beide einmal gezogen haben, in Tagespartien sofort.
create or replace function public.duel_left(d public.duels, p_side text) returns integer language sql volatile set search_path = '' as $$
  select greatest(0, case p_side when 'w' then d.ms_w else d.ms_b end
    - case when d.state = 'live' and (cardinality(d.moves) >= 2 or public.duel_days(d)) and public.duel_turn(d) = p_side then (extract(epoch from clock_timestamp() - d.turn_at) * 1000)::bigint else 0 end)::integer $$;
-- Dieselben Grenzen wie in js/duel.js: gerechnet mit 40 Zügen.
create or replace function public.duel_cat(p_secs integer, p_inc integer, p_variant text) returns text language sql immutable set search_path = '' as $$
  select case when p_variant <> 'std' then p_variant when p_secs >= 86400 then 'daily' when p_secs + 40 * p_inc < 180 then 'bullet' when p_secs + 40 * p_inc < 600 then 'blitz' else 'rapid' end $$;
create or replace function public.duel_elo_of(p_player uuid, p_cat text) returns integer language sql stable set search_path = '' as $$
  select case when p_player is not null then coalesce((select round(e.elo)::integer from public.elos e where e.player = p_player and e.cat = p_cat), 300) end $$;
-- Glicko, wie bei chess.com. p_score: 1 gewonnen, 0.5 remis, 0 verloren. Unter 100 geht es nicht, und ganz sicher ist eine Wertung nie (rd mindestens 50).
create or replace function public.duel_glicko(r double precision, rd double precision, r2 double precision, rd2 double precision, p_score double precision, out elo double precision, out dev double precision)
language plpgsql immutable set search_path = '' as $$
declare q constant double precision := ln(10) / 400; g double precision; e double precision; i double precision;
begin
  g := 1 / sqrt(1 + 3 * (q * rd2 / pi()) ^ 2); e := 1 / (1 + 10 ^ (-g * (r - r2) / 400)); i := 1 / rd ^ 2 + (q * g) ^ 2 * e * (1 - e);
  elo := least(4000, greatest(100, r + q / i * g * (p_score - e))); dev := least(350, greatest(50, sqrt(1 / i)));
end $$;
-- Läuft genau einmal, wenn eine gewertete Partie zu Ende geht. Abgebrochene Partien und Partien gegen sich selbst zählen nicht.
create or replace function public.duel_rate() returns trigger language plpgsql set search_path = '' as $$
declare c text := public.duel_cat(new.secs, new.inc, new.variant); w public.elos; b public.elos; x record; y record; sc double precision;
begin
  insert into public.elos (player, cat) select p, c from unnest(array[new.pl_w, new.pl_b]) p order by p on conflict do nothing;
  perform 1 from public.elos where cat = c and player in (new.pl_w, new.pl_b) order by player for update;
  select * into w from public.elos where player = new.pl_w and cat = c; select * into b from public.elos where player = new.pl_b and cat = c;
  -- Wer lange nicht spielt, dessen Wertung wird wieder unsicherer: nach einem Jahr so unsicher wie am Anfang.
  w.rd := least(350, sqrt(w.rd ^ 2 + 329 * greatest(0, extract(epoch from now() - w.touched) / 86400))); b.rd := least(350, sqrt(b.rd ^ 2 + 329 * greatest(0, extract(epoch from now() - b.touched) / 86400)));
  sc := case new.result when 'w' then 1 when 'b' then 0 else 0.5 end;
  x := public.duel_glicko(w.elo, w.rd, b.elo, b.rd, sc); y := public.duel_glicko(b.elo, b.rd, w.elo, w.rd, 1 - sc);
  new.elo_w := round(w.elo); new.elo_b := round(b.elo); new.gain_w := round(x.elo)::integer - new.elo_w; new.gain_b := round(y.elo)::integer - new.elo_b;
  update public.elos e set elo = v.elo, rd = v.dev, games = e.games + 1, best = greatest(e.best, round(v.elo)::integer), touched = now()
    from (values (new.pl_w, x.elo, x.dev), (new.pl_b, y.elo, y.dev)) v(player, elo, dev) where e.player = v.player and e.cat = c;
  return new;
end $$;
drop trigger if exists duel_rate on public.duels;
create trigger duel_rate before update on public.duels for each row
  when (old.state = 'live' and new.state = 'over' and new.result is not null and new.rated and cardinality(new.moves) >= 2 and new.pl_w <> new.pl_b) execute function public.duel_rate();
create or replace function public.duel_view(d public.duels, p_side text) returns jsonb language sql volatile set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'code', d.code, 'me', p_side, 'state', d.state, 'moves', to_jsonb(d.moves), 'secs', d.secs, 'inc', d.inc, 'variant', d.variant, 'pos', d.pos,
    'w', public.duel_left(d, 'w'), 'b', public.duel_left(d, 'b'), 'result', d.result, 'why', d.why, 'draw', d.draw, 'again', d.again, 'next', d.next, 'rev', d.rev,
    'rated', d.rated, 'elo', case p_side when 'w' then d.elo_w else d.elo_b end, 'foe_elo', case p_side when 'w' then d.elo_b else d.elo_w end, 'gain', case p_side when 'w' then d.gain_w else d.gain_b end, 'foe_gain', case p_side when 'w' then d.gain_b else d.gain_w end,
    'foe', case p_side when 'w' then d.name_b else d.name_w end,
    'at', floor(extract(epoch from d.turn_at) * 1000)::bigint, 'away', coalesce(extract(epoch from clock_timestamp() - case p_side when 'w' then d.seen_b else d.seen_w end)::integer, 0)) $$;
create or replace function public.duel_name(n text) returns text language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(coalesce(n, ''), '[[:cntrl:]]|\s+', ' ', 'g')), 16), '') $$;

create or replace function public.duel_pos(p_variant text) returns integer language sql volatile set search_path = '' as $$
  select case p_variant when '960' then floor(random() * 960)::integer else 518 end $$;
-- Welche Fassung der App eine Spielart kennt. Ältere Apps schicken nichts und bekommen 0.
create or replace function public.duel_rules(p_variant text) returns integer language sql immutable set search_path = '' as $$
  select case when p_variant = 'std' then 0 when p_variant in ('960', 'hill', 'check3', 'zh') then 1 else 2 end $$;
create or replace function public.duel_needs(d public.duels) returns integer language sql immutable set search_path = '' as $$
  select greatest(public.duel_rules(d.variant), case when public.duel_days(d) then 3 else 0 end) $$;

create or replace function public.duel_new(p_name text, p_secs integer, p_inc integer, p_side text, p_variant text, p_player uuid, p_rated boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels; k uuid := gen_random_uuid(); s text := p_side; c text; r bytea;
begin
  if p_secs is null or p_inc is null or not (p_secs between 10 and 10800 and p_inc between 0 and 180 or p_secs in (86400, 172800, 259200, 432000, 604800, 1209600) and p_inc = 0) or p_variant is null or p_variant not in ('std', '960', 'hill', 'check3', 'zh', 'atomic', 'anti', 'horde', 'duck', 'fog') then raise exception 'bad'; end if;
  delete from public.duels x where public.duel_old(x);
  if (select count(*) from public.duels where made > now() - interval '1 minute') >= 60 then raise exception 'busy'; end if;
  if s not in ('w', 'b') or s is null then s := case when random() < 0.5 then 'w' else 'b' end; end if;
  loop
    r := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); c := '';
    for i in 0..5 loop c := c || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(r, i) % 32 + 1, 1); end loop;
    begin
      insert into public.duels (code, key_w, key_b, name_w, name_b, secs, inc, ms_w, ms_b, seen_w, seen_b, variant, pos, rated, pl_w, pl_b)
      values (c, case s when 'w' then k end, case s when 'b' then k end, case s when 'w' then public.duel_name(p_name) end, case s when 'b' then public.duel_name(p_name) end,
        p_secs, p_inc, p_secs * 1000, p_secs * 1000, now(), now(), p_variant, public.duel_pos(p_variant),
        coalesce(p_rated, false) and p_player is not null, case s when 'w' then p_player end, case s when 'b' then p_player end) returning * into d;
      exit;
    exception when unique_violation then null;
    end;
  end loop;
  return public.duel_view(d, s) || jsonb_build_object('key', k);
end $$;

-- Für Apps bis 1.12, die noch keine Wertung kennen.
create or replace function public.duel_new(p_name text, p_secs integer, p_inc integer, p_side text, p_variant text) returns jsonb language sql security definer set search_path = '' as $$
  select public.duel_new(p_name, p_secs, p_inc, p_side, p_variant, null, false) $$;
-- Für Apps bis 1.10, die noch keine Spielarten kennen.
create or replace function public.duel_new(p_name text, p_secs integer, p_inc integer, p_side text) returns jsonb language sql security definer set search_path = '' as $$
  select public.duel_new(p_name, p_secs, p_inc, p_side, 'std') $$;

create or replace function public.duel_peek(p_code text, p_v integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels;
begin
  select * into d from public.duels where code = upper(p_code);
  if not found or d.why = 'abort' or public.duel_old(d) then raise exception 'gone'; end if;
  if d.state <> 'open' then raise exception 'full'; end if;
  if public.duel_needs(d) > coalesce(p_v, 0) then raise exception 'update'; end if;
  return jsonb_build_object('foe', coalesce(d.name_w, d.name_b), 'me', case when d.key_w is null then 'w' else 'b' end, 'secs', d.secs, 'inc', d.inc, 'variant', d.variant,
    'rated', d.rated, 'foe_elo', public.duel_elo_of(coalesce(d.pl_w, d.pl_b), public.duel_cat(d.secs, d.inc, d.variant)));
end $$;
create or replace function public.duel_peek(p_code text) returns jsonb language sql security definer set search_path = '' as $$ select public.duel_peek(p_code, 0) $$;

create or replace function public.duel_join(p_code text, p_name text, p_v integer, p_player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels; k uuid := gen_random_uuid(); s text; c text;
begin
  select * into d from public.duels where code = upper(p_code) for update;
  if not found or d.why = 'abort' or public.duel_old(d) then raise exception 'gone'; end if;
  if d.state <> 'open' then raise exception 'full'; end if;
  if public.duel_needs(d) > coalesce(p_v, 0) then raise exception 'update'; end if;
  s := case when d.key_w is null then 'w' else 'b' end; c := public.duel_cat(d.secs, d.inc, d.variant);
  if s = 'w' then d.pl_w := p_player; else d.pl_b := p_player; end if;
  -- Kommt jemand mit einer älteren App dazu, zählt die Partie nicht für die Wertung.
  update public.duels set key_w = coalesce(key_w, k), key_b = coalesce(key_b, k), name_w = case s when 'w' then public.duel_name(p_name) else name_w end,
    name_b = case s when 'b' then public.duel_name(p_name) else name_b end, state = 'live', turn_at = clock_timestamp(), seen_w = now(), seen_b = now(), touched = now(), rev = rev + 1,
    pl_w = d.pl_w, pl_b = d.pl_b, rated = rated and coalesce(d.pl_w <> d.pl_b, false), elo_w = public.duel_elo_of(d.pl_w, c), elo_b = public.duel_elo_of(d.pl_b, c)
    where id = d.id returning * into d;
  return public.duel_view(d, s) || jsonb_build_object('key', k);
end $$;

create or replace function public.duel_join(p_code text, p_name text, p_v integer) returns jsonb language sql security definer set search_path = '' as $$ select public.duel_join(p_code, p_name, p_v, null) $$;
create or replace function public.duel_join(p_code text, p_name text) returns jsonb language sql security definer set search_path = '' as $$ select public.duel_join(p_code, p_name, 0, null) $$;

create or replace function public.duel_get(p_id uuid, p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels; s text;
begin
  select * into d from public.duels where id = p_id; s := public.duel_side(d, p_key);
  if s is null then raise exception 'gone'; end if;
  update public.duels set seen_w = case s when 'w' then now() else seen_w end, seen_b = case s when 'b' then now() else seen_b end where id = p_id returning * into d;
  return public.duel_view(d, s);
end $$;

-- Der Stand mehrerer Partien auf einmal, für die Liste der Tagespartien und die Hinweise. Was es nicht mehr gibt, fehlt in der Antwort.
create or replace function public.duel_list(p_ids uuid[], p_keys uuid[]) returns jsonb language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.duel_view(d, public.duel_side(d, k.key)) || jsonb_build_object('turn', public.duel_turn(d)) order by k.n), '[]')
    from unnest(p_ids[1:50], p_keys[1:50]) with ordinality k(id, key, n) join public.duels d on d.id = k.id where public.duel_side(d, k.key) is not null $$;

-- p_n: wie viele Züge die App schon kennt. Passt das nicht, kommt nur der aktuelle Stand zurück. So darf die App bei Funklöchern gefahrlos wiederholen.
create or replace function public.duel_move(p_id uuid, p_key uuid, p_n integer, p_move text, p_end text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels; s text; l integer;
begin
  select * into d from public.duels where id = p_id for update; s := public.duel_side(d, p_key);
  if s is null then raise exception 'gone'; end if;
  if p_move is null or not (p_move ~ '^[a-h][1-8][a-h][1-8][qrbn]?$' or d.variant = 'zh' and p_move ~ '^[PNBRQ]@[a-h][1-8]$'
    or d.variant = 'anti' and p_move ~ '^[a-h][1-8][a-h][1-8]k$' or d.variant = 'duck' and p_move ~ '^[a-h][1-8][a-h][1-8][qrbn]?[*][a-h][1-8]$') or cardinality(d.moves) >= 1000 then raise exception 'bad'; end if;
  l := public.duel_left(d, s);
  if d.state <> 'live' or public.duel_turn(d) <> s or cardinality(d.moves) <> p_n or l <= 0 then return public.duel_view(d, s); end if;
  if public.duel_days(d) then l := d.secs * 1000; elsif p_n >= 2 then l := l + d.inc * 1000; end if;
  update public.duels set moves = moves || p_move, ms_w = case s when 'w' then l else ms_w end, ms_b = case s when 'b' then l else ms_b end,
    turn_at = clock_timestamp(), draw = case when draw = s then draw end, touched = now(), rev = rev + 1,
    seen_w = case s when 'w' then now() else seen_w end, seen_b = case s when 'b' then now() else seen_b end,
    state = case when p_end is null then state else 'over' end, why = left(p_end, 10),
    result = case when p_end is null then null when p_end in ('mate', 'hill', 'checks', 'king', 'boom', 'horde') then s when p_end in ('stuck', 'empty') then case s when 'w' then 'b' else 'w' end else 'd' end
    where id = p_id returning * into d;
  return public.duel_view(d, s);
end $$;

create or replace function public.duel_act(p_id uuid, p_key uuid, p_act text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.duels; s text; o text; t text; n uuid; c text;
begin
  select * into d from public.duels where id = p_id for update; s := public.duel_side(d, p_key);
  if s is null then raise exception 'gone'; end if;
  o := case s when 'w' then 'b' else 'w' end; t := public.duel_turn(d);
  if p_act = 'abort' and (d.state = 'open' or d.state = 'live' and cardinality(d.moves) < 2) then
    update public.duels set state = 'over', why = 'abort' where id = p_id;
  elsif p_act = 'resign' and d.state = 'live' then
    update public.duels set state = 'over', result = o, why = 'resign' where id = p_id;
  elsif p_act = 'draw' and d.state = 'live' and d.draw = o then
    update public.duels set state = 'over', result = 'd', why = 'agree', draw = null where id = p_id;
  elsif p_act = 'draw' and d.state = 'live' then
    update public.duels set draw = s where id = p_id;
  elsif p_act = 'nodraw' and d.draw = o then
    update public.duels set draw = null where id = p_id;
  elsif p_act in ('flag', 'lone') and d.state = 'live' and public.duel_days(d) and cardinality(d.moves) < 2 and public.duel_left(d, t) <= 0 then
    update public.duels set state = 'over', why = 'abort' where id = p_id;
  elsif p_act in ('flag', 'lone') and d.state = 'live' and cardinality(d.moves) >= 2 and public.duel_left(d, t) <= 0 then
    update public.duels set state = 'over', result = case when p_act = 'lone' then 'd' when t = 'w' then 'b' else 'w' end, why = p_act,
      ms_w = case t when 'w' then 0 else ms_w end, ms_b = case t when 'b' then 0 else ms_b end where id = p_id;
  elsif p_act = 'again' and d.state = 'over' and d.next is null and d.key_w is not null and d.key_b is not null then
    if d.again = o then
      c := public.duel_cat(d.secs, d.inc, d.variant);
      insert into public.duels (key_w, key_b, name_w, name_b, secs, inc, ms_w, ms_b, state, turn_at, seen_w, seen_b, variant, pos, rated, pl_w, pl_b, elo_w, elo_b)
      values (d.key_b, d.key_w, d.name_b, d.name_w, d.secs, d.inc, d.secs * 1000, d.secs * 1000, 'live', clock_timestamp(), now(), now(), d.variant, public.duel_pos(d.variant),
        d.rated, d.pl_b, d.pl_w, public.duel_elo_of(d.pl_b, c), public.duel_elo_of(d.pl_w, c)) returning id into n;
      update public.duels set next = n where id = p_id;
    else update public.duels set again = s where id = p_id; end if;
  else return public.duel_view(d, s); end if;
  update public.duels set rev = rev + 1, touched = now() where id = p_id returning * into d;
  return public.duel_view(d, s);
end $$;

-- Eigene Wertungen, je Klasse. Die Kennung kennt nur das eigene Gerät (und das eigene Konto).
create or replace function public.duel_elos(p_player uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(cat, jsonb_build_object('elo', round(elo)::integer, 'games', games, 'best', best)), '{}') from public.elos where player = p_player $$;
create or replace function public.duel_forget(p_player uuid) returns boolean language sql security definer set search_path = '' as $$
  update public.duels set pl_w = nullif(pl_w, p_player), pl_b = nullif(pl_b, p_player), rated = false where p_player in (pl_w, pl_b);
  delete from public.elos where player = p_player; select true $$;

revoke all on function public.duel_days(public.duels), public.duel_old(public.duels), public.duel_needs(public.duels), public.duel_side(public.duels, uuid), public.duel_turn(public.duels), public.duel_left(public.duels, text), public.duel_view(public.duels, text), public.duel_name(text), public.duel_pos(text), public.duel_rules(text), public.duel_cat(integer, integer, text), public.duel_elo_of(uuid, text), public.duel_glicko(double precision, double precision, double precision, double precision, double precision), public.duel_rate() from public, anon, authenticated;
grant execute on function public.duel_new(text, integer, integer, text), public.duel_new(text, integer, integer, text, text), public.duel_new(text, integer, integer, text, text, uuid, boolean), public.duel_peek(text), public.duel_peek(text, integer), public.duel_join(text, text), public.duel_join(text, text, integer), public.duel_join(text, text, integer, uuid), public.duel_elos(uuid), public.duel_forget(uuid), public.duel_get(uuid, uuid), public.duel_list(uuid[], uuid[]), public.duel_move(uuid, uuid, integer, text, text), public.duel_act(uuid, uuid, text) to anon, authenticated;

-- Jede Nacht alte Partien löschen, und Wertungen, die zwei Jahre niemand gebraucht hat. Geht das hier nicht, räumt auch jede neue Einladung auf.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('pawnup-duels', '17 3 * * *', 'delete from public.duels d where public.duel_old(d); delete from public.elos where touched < now() - interval ''2 years''');
exception when others then raise notice 'pg_cron nicht verfügbar'; end $$;
