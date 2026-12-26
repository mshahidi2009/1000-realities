-- One row per saved environment: the scenario and settings that grow the map,
-- plus the realities and plans saved inside it.
create table public.environments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Untitled environment' check (char_length(name) between 1 and 120),
  settings jsonb not null,
  saved jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint environments_size check (pg_column_size(settings) + pg_column_size(saved) < 2000000)
);

create index environments_user_updated on public.environments (user_id, updated_at desc);

alter table public.environments enable row level security;

create policy "Read own environments" on public.environments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own environments" on public.environments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own environments" on public.environments
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own environments" on public.environments
  for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger environments_touch before update on public.environments
  for each row execute function public.touch_updated_at();

revoke all on public.environments from anon;
grant select, insert, update, delete on public.environments to authenticated;
