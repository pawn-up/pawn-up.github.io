-- Pawn Up: Konto mit Abgleich. Einmal im SQL-Editor von Supabase ausführen, mehrmals schadet nicht.
create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 500000),
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.progress enable row level security;
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

drop policy if exists "eigenen Stand lesen" on public.progress;
drop policy if exists "eigenen Stand anlegen" on public.progress;
drop policy if exists "eigenen Stand ändern" on public.progress;
create policy "eigenen Stand lesen" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigenen Stand anlegen" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigenen Stand ändern" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Speichert nur, wenn inzwischen kein anderes Gerät gespeichert hat. Sonst kommt 0 zurück und die App führt erst zusammen.
create or replace function public.save_progress(p_data jsonb, p_revision integer) returns integer
language plpgsql security invoker set search_path = '' as $$
declare r integer;
begin
  if p_revision = 0 then
    insert into public.progress (user_id, data) values ((select auth.uid()), p_data) on conflict (user_id) do nothing returning revision into r;
  else
    update public.progress set data = p_data, revision = revision + 1, updated_at = now()
      where user_id = (select auth.uid()) and revision = p_revision returning revision into r;
  end if;
  return coalesce(r, 0);
end $$;

-- Löscht das eigene Konto. Der gespeicherte Stand verschwindet dabei mit.
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.save_progress(jsonb, integer) from public, anon;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.save_progress(jsonb, integer) to authenticated;
grant execute on function public.delete_account() to authenticated;
