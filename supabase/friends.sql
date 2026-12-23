-- Execute after schema.sql in the Supabase SQL Editor.
begin;

create table if not exists public.zapnick_friend_requests (
  sender_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  recipient_id uuid not null references public.zapnick_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sender_id, recipient_id),
  check (sender_id <> recipient_id)
);

create unique index if not exists zapnick_friend_requests_pair
  on public.zapnick_friend_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id));

create table if not exists public.zapnick_friendships (
  user_low uuid not null references public.zapnick_profiles(id) on delete cascade,
  user_high uuid not null references public.zapnick_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_low, user_high),
  check (user_low < user_high)
);

alter table public.zapnick_friend_requests enable row level security;
alter table public.zapnick_friendships enable row level security;
revoke all on public.zapnick_friend_requests, public.zapnick_friendships from public, anon, authenticated;
grant select on public.zapnick_friend_requests, public.zapnick_friendships to authenticated;
grant insert (sender_id, recipient_id) on public.zapnick_friend_requests to authenticated;

drop policy if exists "Participants can view requests" on public.zapnick_friend_requests;
create policy "Participants can view requests"
  on public.zapnick_friend_requests for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));

drop policy if exists "Users send their own requests" on public.zapnick_friend_requests;
create policy "Users send their own requests"
  on public.zapnick_friend_requests for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and sender_id <> recipient_id
    and not exists (
      select 1 from public.zapnick_friendships
      where user_low = least(sender_id, recipient_id)
        and user_high = greatest(sender_id, recipient_id)
    )
  );

drop policy if exists "Participants can view friendships" on public.zapnick_friendships;
create policy "Participants can view friendships"
  on public.zapnick_friendships for select to authenticated
  using ((select auth.uid()) in (user_low, user_high));

create or replace function public.zapnick_accept_friend_request(requester uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient uuid := auth.uid();
begin
  if recipient is null then
    raise exception 'Autenticação necessária' using errcode = '42501';
  end if;

  delete from public.zapnick_friend_requests
    where sender_id = requester and recipient_id = recipient;
  if not found then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;

  insert into public.zapnick_friendships (user_low, user_high)
    values (least(requester, recipient), greatest(requester, recipient))
    on conflict do nothing;
end;
$$;

revoke all on function public.zapnick_accept_friend_request(uuid) from public, anon, authenticated;
grant execute on function public.zapnick_accept_friend_request(uuid) to authenticated;

commit;
