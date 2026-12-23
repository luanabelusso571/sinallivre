-- Execute after schema.sql and friends.sql in the Supabase SQL Editor.
begin;

create table if not exists public.zapnick_friend_rooms (
  room_id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.zapnick_profiles(id) on delete cascade,
  user_high uuid not null references public.zapnick_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_low, user_high),
  check (user_low < user_high)
);

create table if not exists public.zapnick_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.zapnick_friend_rooms(room_id) on delete cascade,
  sender_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  ciphertext jsonb not null,
  created_at timestamptz not null default now(),
  check (octet_length(ciphertext::text) <= 2097152)
);

create table if not exists public.zapnick_conversation_key_backups (
  room_id uuid not null references public.zapnick_friend_rooms(room_id) on delete cascade,
  user_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  wrapped_key jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id),
  check (octet_length(wrapped_key::text) <= 4096)
);

create index if not exists zapnick_messages_room_time
  on public.zapnick_messages (room_id, created_at);

alter table public.zapnick_friend_rooms enable row level security;
alter table public.zapnick_messages enable row level security;
alter table public.zapnick_conversation_key_backups enable row level security;
revoke all on public.zapnick_friend_rooms, public.zapnick_messages from public, anon, authenticated;
revoke all on public.zapnick_conversation_key_backups from public, anon, authenticated;
grant select on public.zapnick_friend_rooms to authenticated;
grant select on public.zapnick_messages to authenticated;
grant insert (room_id, sender_id, ciphertext) on public.zapnick_messages to authenticated;
grant select on public.zapnick_conversation_key_backups to authenticated;
grant insert (room_id, user_id, wrapped_key), update (wrapped_key) on public.zapnick_conversation_key_backups to authenticated;
grant delete on public.zapnick_conversation_key_backups to authenticated;

drop policy if exists "Room participants can view rooms" on public.zapnick_friend_rooms;
create policy "Room participants can view rooms"
  on public.zapnick_friend_rooms for select to authenticated
  using ((select auth.uid()) in (user_low, user_high));

drop policy if exists "Room participants can view encrypted messages" on public.zapnick_messages;
create policy "Room participants can view encrypted messages"
  on public.zapnick_messages for select to authenticated
  using (
    exists (
      select 1 from public.zapnick_friend_rooms room
      where room.room_id = zapnick_messages.room_id
        and (select auth.uid()) in (room.user_low, room.user_high)
    )
  );

drop policy if exists "Users can send encrypted messages as themselves" on public.zapnick_messages;
create policy "Users can send encrypted messages as themselves"
  on public.zapnick_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.zapnick_friend_rooms room
      where room.room_id = zapnick_messages.room_id
        and (select auth.uid()) in (room.user_low, room.user_high)
    )
  );

drop policy if exists "Users can read only their own wrapped keys" on public.zapnick_conversation_key_backups;
create policy "Users can read only their own wrapped keys"
  on public.zapnick_conversation_key_backups for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can save only their own wrapped keys" on public.zapnick_conversation_key_backups;
create policy "Users can save only their own wrapped keys"
  on public.zapnick_conversation_key_backups for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.zapnick_friend_rooms room
      where room.room_id = zapnick_conversation_key_backups.room_id
        and (select auth.uid()) in (room.user_low, room.user_high)
    )
  );

drop policy if exists "Users can update only their own wrapped keys" on public.zapnick_conversation_key_backups;
create policy "Users can update only their own wrapped keys"
  on public.zapnick_conversation_key_backups for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.zapnick_friend_rooms room
      where room.room_id = zapnick_conversation_key_backups.room_id
        and (select auth.uid()) in (room.user_low, room.user_high)
    )
  );

drop policy if exists "Users can delete only their own wrapped keys" on public.zapnick_conversation_key_backups;
create policy "Users can delete only their own wrapped keys"
  on public.zapnick_conversation_key_backups for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.zapnick_get_or_create_friend_room(friend uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester uuid := auth.uid();
  room uuid;
begin
  if requester is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;
  if friend is null or requester = friend then
    raise exception 'Amigo inválido' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.zapnick_friendships
    where user_low = least(requester, friend)
      and user_high = greatest(requester, friend)
  ) then
    raise exception 'É necessário aceitar o pedido de amizade antes de conversar'
      using errcode = '42501';
  end if;

  insert into public.zapnick_friend_rooms (user_low, user_high)
    values (least(requester, friend), greatest(requester, friend))
    on conflict (user_low, user_high) do nothing;
  select room_id into room from public.zapnick_friend_rooms
    where user_low = least(requester, friend)
      and user_high = greatest(requester, friend);
  return room;
end;
$$;

revoke all on function public.zapnick_get_or_create_friend_room(uuid) from public, anon, authenticated;
grant execute on function public.zapnick_get_or_create_friend_room(uuid) to authenticated;

commit;
