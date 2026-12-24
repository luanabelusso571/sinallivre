-- Execute no SQL Editor de um projeto Supabase antes de habilitar contas no app.
begin;

create table if not exists public.zapnick_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null unique,
  constraint zapnick_nickname_format check (
    nickname ~ '^[a-z0-9_]{3,20}$'
    and nickname not in ('usuario', 'user', 'admin', 'zapnick', 'suporte', 'official')
  )
);

alter table public.zapnick_profiles alter column nickname set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.zapnick_profiles'::regclass
      and conname = 'zapnick_nickname_format'
  ) then
    alter table public.zapnick_profiles
      add constraint zapnick_nickname_format check (
        nickname ~ '^[a-z0-9_]{3,20}$'
        and nickname not in ('usuario', 'user', 'admin', 'zapnick', 'suporte', 'official')
      );
  end if;
end;
$$;

create unique index if not exists zapnick_profiles_nickname_canonical_uq
  on public.zapnick_profiles (lower(nickname));

do $$
begin
  if not exists (
    select 1 from pg_index i
    where i.indexrelid = 'public.zapnick_profiles_nickname_canonical_uq'::regclass
      and i.indrelid = 'public.zapnick_profiles'::regclass
      and i.indisunique and i.indisvalid and i.indisready
      and i.indnkeyatts = 1 and i.indnatts = 1 and i.indpred is null
      and pg_get_expr(i.indexprs, i.indrelid) = 'lower(nickname)'
  ) then
    raise exception 'O índice de apelidos existente não garante a unicidade. Corrija-o antes de continuar.';
  end if;
end;
$$;

alter table public.zapnick_profiles enable row level security;
revoke all on public.zapnick_profiles from anon, authenticated;
grant select on public.zapnick_profiles to authenticated;
grant insert (id, nickname), update (id, nickname) on public.zapnick_profiles to authenticated;

drop policy if exists "Profiles visible to authenticated users" on public.zapnick_profiles;
create policy "Profiles visible to authenticated users"
  on public.zapnick_profiles for select to authenticated
  using (true);

drop policy if exists "Users create their own profile" on public.zapnick_profiles;
create policy "Users create their own profile"
  on public.zapnick_profiles for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users update their own profile" on public.zapnick_profiles;
create policy "Users update their own profile"
  on public.zapnick_profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

commit;
