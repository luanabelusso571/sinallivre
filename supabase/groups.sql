-- Execute after schema.sql, friends.sql and vip.sql. Group keys are never stored here.
begin;

create table if not exists public.zapnick_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  is_public boolean not null default false,
  owner_id uuid references public.zapnick_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (is_public or owner_id is not null)
);

create table if not exists public.zapnick_group_members (
  group_id uuid not null references public.zapnick_groups(id) on delete cascade,
  user_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  primary key (group_id, user_id)
);

create table if not exists public.zapnick_group_invites (
  group_id uuid not null references public.zapnick_groups(id) on delete cascade,
  user_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  primary key (group_id, user_id)
);

create table if not exists public.zapnick_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.zapnick_groups(id) on delete cascade,
  sender_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  ciphertext jsonb not null,
  created_at timestamptz not null default now(),
  check (octet_length(ciphertext::text) <= 2097152)
);
create index if not exists zapnick_group_messages_time
  on public.zapnick_group_messages (group_id, created_at);

alter table public.zapnick_groups enable row level security;
alter table public.zapnick_group_members enable row level security;
alter table public.zapnick_group_invites enable row level security;
alter table public.zapnick_group_messages enable row level security;
revoke all on public.zapnick_groups, public.zapnick_group_members,
  public.zapnick_group_invites, public.zapnick_group_messages from public, anon, authenticated;
grant select on public.zapnick_group_members to authenticated;
grant select on public.zapnick_group_messages to authenticated;
grant insert (group_id, sender_id, ciphertext) on public.zapnick_group_messages to authenticated;

drop policy if exists "Members see own membership" on public.zapnick_group_members;
create policy "Members see own membership" on public.zapnick_group_members
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Members read group messages" on public.zapnick_group_messages;
create policy "Members read group messages" on public.zapnick_group_messages
  for select to authenticated using (
    exists (select 1 from public.zapnick_vip_memberships v where v.user_id = (select auth.uid()))
    and exists (
    select 1 from public.zapnick_group_members m
    where m.group_id = zapnick_group_messages.group_id and m.user_id = (select auth.uid())
  ));
drop policy if exists "Members send group messages" on public.zapnick_group_messages;
create policy "Members send group messages" on public.zapnick_group_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.zapnick_vip_memberships v where v.user_id = (select auth.uid()))
    and exists (
      select 1 from public.zapnick_group_members m
      where m.group_id = zapnick_group_messages.group_id and m.user_id = (select auth.uid())
    )
  );

insert into public.zapnick_groups (id, name, is_public) values
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00001', '👽 Alienígenas e universo', true),
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00002', '🤝 Amizade e conversa', true),
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00003', '🌿 Natureza e animais', true),
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00004', '🎵 Música e arte', true),
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00005', '📱 Tecnologia', true),
  ('e44ff4cb-24ab-4bdf-b390-65f34ba00006', '🍳 Culinária', true)
on conflict (id) do nothing;

create or replace function public.zapnick_list_groups()
returns table (id uuid, name text, is_public boolean, owner_id uuid, is_member boolean, invited boolean)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.is_public, g.owner_id,
    exists (select 1 from public.zapnick_group_members m where m.group_id = g.id and m.user_id = auth.uid()),
    exists (select 1 from public.zapnick_group_invites i where i.group_id = g.id and i.user_id = auth.uid())
  from public.zapnick_groups g
  where auth.uid() is not null
    and exists (select 1 from public.zapnick_vip_memberships v where v.user_id = auth.uid())
    and (
    g.is_public
    or exists (select 1 from public.zapnick_group_members m where m.group_id = g.id and m.user_id = auth.uid())
    or exists (select 1 from public.zapnick_group_invites i where i.group_id = g.id and i.user_id = auth.uid())
  )
  order by g.is_public desc, g.name, g.id
  limit 200;
$$;

create or replace function public.zapnick_create_private_group(p_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare requester uuid := auth.uid(); new_id uuid;
begin
  if requester is null or not exists (select 1 from public.zapnick_vip_memberships v where v.user_id = requester) then
    raise exception 'Conta com acesso confirmado necessária' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 80 then
    raise exception 'Nome inválido' using errcode = '22023';
  end if;
  insert into public.zapnick_groups(name, is_public, owner_id)
    values (btrim(p_name), false, requester) returning id into new_id;
  insert into public.zapnick_group_members(group_id, user_id) values (new_id, requester);
  return new_id;
end;
$$;

create or replace function public.zapnick_invite_group_member(p_group_id uuid, p_nickname text)
returns void language plpgsql security definer set search_path = ''
as $$
declare requester uuid := auth.uid(); recipient uuid;
begin
  if requester is null
    or not exists (select 1 from public.zapnick_vip_memberships v where v.user_id = requester)
    or not exists (
    select 1 from public.zapnick_groups g
    where g.id = p_group_id and not g.is_public and g.owner_id = requester
  ) then raise exception 'Convite não autorizado' using errcode = '42501'; end if;
  select id into recipient from public.zapnick_profiles where nickname = lower(btrim(p_nickname));
  if recipient is null or not exists (
    select 1 from public.zapnick_friendships f
    where f.user_low = least(requester, recipient) and f.user_high = greatest(requester, recipient)
  ) then raise exception 'Convide um amigo aceito pelo apelido' using errcode = '22023'; end if;
  if exists (select 1 from public.zapnick_group_members m where m.group_id = p_group_id and m.user_id = recipient) then
    raise exception 'Essa pessoa já participa do grupo' using errcode = '22023';
  end if;
  insert into public.zapnick_group_invites(group_id, user_id)
    values (p_group_id, recipient) on conflict do nothing;
end;
$$;

create or replace function public.zapnick_join_group(p_group_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare requester uuid := auth.uid();
begin
  if requester is null
    or not exists (select 1 from public.zapnick_vip_memberships v where v.user_id = requester)
    or not exists (
    select 1 from public.zapnick_groups g where g.id = p_group_id and (
      g.is_public or exists (
        select 1 from public.zapnick_group_invites i
        where i.group_id = g.id and i.user_id = requester
      ) or exists (
        select 1 from public.zapnick_group_members m
        where m.group_id = g.id and m.user_id = requester
      )
    )
  ) then raise exception 'Entrada não autorizada' using errcode = '42501'; end if;
  insert into public.zapnick_group_members(group_id, user_id)
    values (p_group_id, requester) on conflict do nothing;
  delete from public.zapnick_group_invites where group_id = p_group_id and user_id = requester;
end;
$$;

create or replace function public.zapnick_leave_group(p_group_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare requester uuid := auth.uid();
begin
  if requester is null then raise exception 'Autenticação necessária' using errcode = '42501'; end if;
  if exists (select 1 from public.zapnick_groups g where g.id = p_group_id and not g.is_public and g.owner_id = requester) then
    raise exception 'O criador ainda não pode sair do grupo privado' using errcode = '22023';
  end if;
  delete from public.zapnick_group_members where group_id = p_group_id and user_id = requester;
  if not found then raise exception 'Você não participa deste grupo' using errcode = '22023'; end if;
end;
$$;

revoke all on function public.zapnick_list_groups() from public, anon, authenticated;
revoke all on function public.zapnick_create_private_group(text) from public, anon, authenticated;
revoke all on function public.zapnick_invite_group_member(uuid, text) from public, anon, authenticated;
revoke all on function public.zapnick_join_group(uuid) from public, anon, authenticated;
revoke all on function public.zapnick_leave_group(uuid) from public, anon, authenticated;
grant execute on function public.zapnick_list_groups() to authenticated;
grant execute on function public.zapnick_create_private_group(text) to authenticated;
grant execute on function public.zapnick_invite_group_member(uuid, text) to authenticated;
grant execute on function public.zapnick_join_group(uuid) to authenticated;
grant execute on function public.zapnick_leave_group(uuid) to authenticated;
commit;
