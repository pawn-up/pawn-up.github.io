-- Prüft supabase/setup.sql mit einer nachgebauten auth-Umgebung: psql -v ON_ERROR_STOP=1 -f tools/setup_test.sql (aus dem Hauptordner)
create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
\i supabase/setup.sql
\i supabase/setup.sql
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
create function public.soll(n text, ok boolean) returns void language plpgsql as $$ begin if ok then raise notice 'ok   %', n; else raise exception 'FAIL %', n; end if; end $$;
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.soll('erster Stand', public.save_progress('{"a":1}', 0) = 1);
select public.soll('zweites Gerät ohne Kenntnis überschreibt nicht', public.save_progress('{"a":9}', 0) = 0);
select public.soll('passende Revision', public.save_progress('{"a":2}', 1) = 2);
select public.soll('alte Revision abgelehnt', public.save_progress('{"a":3}', 1) = 0 and (select data->>'a' from public.progress) = '2');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select public.soll('fremder Stand unsichtbar', (select count(*) from public.progress) = 0);
update public.progress set data = '{}';
do $$ begin insert into public.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{}'); raise exception 'FAIL fremd anlegen'; exception when insufficient_privilege or unique_violation then raise notice 'ok   fremd anlegen verboten'; end $$;
select public.save_progress('{"b":1}', 0); select public.delete_account();
reset role;
select public.soll('nur das eigene Konto gelöscht', (select count(*) from auth.users) = 1 and (select data->>'a' from public.progress) = '2' and (select count(*) from public.progress) = 1);
set role anon;
do $$ begin perform 1 from public.progress; raise exception 'FAIL anon liest'; exception when insufficient_privilege then raise notice 'ok   ohne Anmeldung nichts lesbar'; end $$;
do $$ begin perform public.delete_account(); raise exception 'FAIL anon löscht'; exception when insufficient_privilege then raise notice 'ok   ohne Anmeldung nichts löschbar'; end $$;
