-- Who agreed to which version of the User Agreement and Privacy Policy, and when.
-- Rows are append-only for users: they can add and read their own, never edit or remove.
create table public.agreement_acceptances (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document text not null check (document in ('terms', 'privacy')),
  version text not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  primary key (user_id, document, version)
);

alter table public.agreement_acceptances enable row level security;

create policy "Users read their own acceptances"
  on public.agreement_acceptances for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users record their own acceptances"
  on public.agreement_acceptances for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Column grants: the database, not the browser, sets who and when.
revoke all on public.agreement_acceptances from anon, authenticated;
grant select on public.agreement_acceptances to authenticated;
grant insert (document, version) on public.agreement_acceptances to authenticated;

-- In-app account deletion (App Store guideline 5.1.1(v)). Takes no arguments:
-- a signed-in user can only ever delete themselves.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
